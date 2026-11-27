"""InterviewPilot - LiveKit real-time voice agent worker."""

import asyncio
import json
import logging
import os
import re
import threading
import time
from collections.abc import Awaitable, Callable, Coroutine
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

from dotenv import load_dotenv
from livekit import agents, rtc
from livekit.agents import (
    Agent,
    AgentSession,
    JobContext,
    RoomInputOptions,
    StopResponse,
    llm,
)
from livekit.plugins import groq, silero

from rag import CandidateContextStore, CardIngestor, CardRetriever, VectorStoreManager
from rag.models import InterviewCard

from .config import get_settings
from .evaluator import ResponseEvaluator
from .models import (
    CriterionEvaluation,
    EvaluationEvent,
    InterviewConfig,
    QuestionStartedEvent,
    TranscriptEntryEvent,
    fit_config_to_available_cards,
)
from .prompts import get_agent_system_prompt
from .session_state import InterviewSessionState

load_dotenv()

logger = logging.getLogger(__name__)

_ingestor: CardIngestor | None = None
_vectorstore: VectorStoreManager | None = None
_retriever: CardRetriever | None = None

_SKIP_PHRASES = frozenset({"skip", "skip question", "next question", "pass", "pass question"})
_MIN_VOICE_WORDS = 4


def get_rag_pipeline() -> tuple[CardIngestor, VectorStoreManager, CardRetriever]:
    """Initialize and cache the RAG pipeline once per process."""
    global _ingestor, _vectorstore, _retriever
    if _ingestor is None or _vectorstore is None or _retriever is None:
        settings = get_settings()
        _ingestor = CardIngestor()
        _ingestor.load_cards()

        _vectorstore = VectorStoreManager(
            persist_directory=settings.chroma_persist_dir,
            embedding_model=settings.embedding_model,
        )
        _vectorstore.index_cards(list(_ingestor.cards.values()))

        _retriever = CardRetriever(
            ingestor=_ingestor,
            vectorstore_manager=_vectorstore,
        )
    return _ingestor, _vectorstore, _retriever


def select_follow_up_prompt(card: InterviewCard, eval_event: EvaluationEvent) -> str | None:
    """Choose the best follow-up question targeting the weakest rubric criterion."""
    if eval_event.targeted_follow_up:
        return eval_event.targeted_follow_up

    if not card.follow_up_prompts or not eval_event.criteria:
        return None

    weakest: CriterionEvaluation = min(eval_event.criteria, key=lambda c: c.score)
    rubric_desc = ""
    for crit in card.rubric:
        if crit.name.lower() == weakest.criterion.lower():
            rubric_desc = crit.description
            break

    target_words = set(re.findall(r"[a-z]{3,}", f"{weakest.criterion.replace('_', ' ')} {rubric_desc}".lower()))
    best_prompt = card.follow_up_prompts[0]
    best_overlap = -1
    for prompt in card.follow_up_prompts:
        prompt_words = set(re.findall(r"[a-z]{3,}", prompt.lower()))
        overlap = len(target_words & prompt_words)
        if overlap > best_overlap:
            best_overlap = overlap
            best_prompt = prompt
    return best_prompt


class InterviewAgent(Agent):
    """Single-brain deterministic interview agent overriding LiveKit turn handling."""

    def __init__(
        self,
        instructions: str,
        on_answer: Callable[[str, str], Awaitable[None]],
    ) -> None:
        super().__init__(instructions=instructions)
        self._on_answer = on_answer

    async def on_user_turn_completed(
        self,
        turn_ctx: llm.ChatContext,
        new_message: llm.ChatMessage,
    ) -> None:
        text = (new_message.text_content or "").strip()
        if text:
            await self._on_answer(text, "voice")
        raise StopResponse()


async def entrypoint(ctx: JobContext) -> None:
    """Main entrypoint for LiveKit voice agent room session."""
    logger.info("Worker connected to room: %s", ctx.room.name)
    settings = get_settings()

    await ctx.connect(auto_subscribe=agents.AutoSubscribe.AUDIO_ONLY)

    participant = await ctx.wait_for_participant()
    logger.info("Candidate participant joined: %s", participant.identity)

    raw_config: dict[str, Any] = {}
    if participant.metadata:
        try:
            raw_config = json.loads(participant.metadata)
        except Exception as e:
            logger.warning("Malformed participant metadata '%s', using defaults: %s", participant.metadata, e)

    try:
        config = InterviewConfig.model_validate(raw_config)
    except Exception as e:
        logger.warning("Invalid interview configuration, falling back to defaults: %s", e)
        config = InterviewConfig()

    logger.info(
        "Session configuration: track='%s', level='%s', questions=%d, role='%s', topic='%s', has_context=%s",
        config.interview_type,
        config.level,
        config.question_count,
        config.target_role,
        config.focus_topic,
        bool(config.candidate_context),
    )

    ingestor, _, retriever = get_rag_pipeline()
    requested_question_count = config.question_count
    try:
        config, available_question_count = fit_config_to_available_cards(
            config,
            list(ingestor.cards.values()),
        )
    except ValueError as error:
        logger.error("%s", error)
        return
    if requested_question_count > available_question_count:
        logger.warning(
            "Requested %d questions, but only %d cards are available for category '%s' and level '%s'; shortening the session.",
            requested_question_count,
            available_question_count,
            config.interview_type,
            config.level,
        )

    context_store: CandidateContextStore | None = None
    if config.candidate_context:
        context_store = CandidateContextStore(
            text=config.candidate_context,
            embedding_model=settings.embedding_model,
        )
        logger.info("Indexed %d candidate resume/JD context chunks.", len(context_store.chunks))

    session_state = InterviewSessionState(session_id=ctx.room.name, config=config)
    turn_lock = asyncio.Lock()
    event_loop = asyncio.get_running_loop()
    background_tasks: set[asyncio.Task[None]] = set()

    def retrieve_next_card() -> tuple[InterviewCard | None, float, list[str]]:
        base_query = config.focus_topic or f"{config.interview_type} interview {config.level} {config.target_role or ''}".strip()
        query = context_store.build_retrieval_query(base_query) if context_store else base_query
        start_r = time.perf_counter()
        retrieved_cards = retriever.retrieve_cards(
            query=query,
            category=config.interview_type,
            level=config.level,
            k=1,
            exclude_ids=session_state.used_card_ids,
            mode="hybrid",
        )
        elapsed_ms = (time.perf_counter() - start_r) * 1000.0
        if not retrieved_cards:
            return None, elapsed_ms, []
        card = retrieved_cards[0].card
        snippets: list[str] = []
        if context_store and not context_store.is_empty:
            snippets = [c.text for c in context_store.retrieve(f"{card.title} {card.question}", k=2)]
        return card, elapsed_ms, snippets

    first_card, initial_retrieval_ms, initial_context = retrieve_next_card()
    if first_card is None:
        logger.error("Failed to retrieve an available interview card.")
        return

    session_state.advance_question(first_card, retrieval_ms=initial_retrieval_ms)
    evaluator = ResponseEvaluator()

    async def publish_event(event_data: dict[str, Any]) -> None:
        try:
            payload = json.dumps(event_data).encode("utf-8")
            if ctx.room.local_participant:
                await ctx.room.local_participant.publish_data(
                    payload,
                    reliable=True,
                )
        except Exception as e:
            logger.error("Failed to publish data event to LiveKit room: %s", e)

    async def announce_question(
        *,
        question_text: str | None = None,
        is_follow_up: bool = False,
        retrieval_ms: float = 0.0,
        retrieved_context: list[str] | None = None,
    ) -> None:
        card = session_state.current_card
        if card is None:
            return
        await publish_event(
            QuestionStartedEvent(
                session_id=session_state.session_id,
                question_id=card.id,
                question_number=session_state.main_question_index,
                question_count=config.question_count,
                question_title=card.title,
                question_text=question_text or card.question,
                rubric_criteria=[c.name for c in card.rubric],
                is_follow_up=is_follow_up,
                retrieval_ms=round(retrieval_ms, 2),
                retrieved_context=list(retrieved_context or []),
            ).model_dump()
        )

    session_holder: dict[str, Any] = {}

    async def speak(text: str) -> None:
        cleaned = text.strip()
        if not cleaned:
            return
        active_session = session_holder.get("session")
        if active_session is None:
            await publish_event(TranscriptEntryEvent(speaker="agent", text=cleaned).model_dump())
            return
        try:
            await active_session.say(cleaned, allow_interruptions=True)
        except Exception as e:
            logger.warning("TTS synthesis failed, falling back to text transcript: %s", e)
            await publish_event(TranscriptEntryEvent(speaker="agent", text=cleaned).model_dump())

    async def conclude_session(message: str) -> None:
        if session_state.has_ended:
            return
        final_report = session_state.build_final_report()
        await publish_event(final_report.model_dump())
        await speak(message)

    async def advance_to_next_or_conclude(transition_prefix: str = "") -> None:
        if session_state.is_complete():
            await conclude_session(
                f"{transition_prefix} That concludes our mock interview. Your complete rubric report is ready on screen.".strip()
            )
            return

        next_card, next_retrieval_ms, next_context = retrieve_next_card()
        if next_card is None:
            logger.warning("No unused interview cards remain; ending the session early.")
            await conclude_session(
                "We have covered all available questions for this track. Your performance report is ready."
            )
            return

        session_state.advance_question(next_card, retrieval_ms=next_retrieval_ms)
        await announce_question(
            retrieval_ms=next_retrieval_ms,
            retrieved_context=next_context,
        )
        lead = f"{transition_prefix} Moving to question {session_state.main_question_index}.".strip()
        await speak(f"{lead} {next_card.question}")

    async def handle_candidate_answer(transcript: str, source: str = "voice") -> None:
        cleaned = transcript.strip()
        if not cleaned or session_state.has_ended or not session_state.current_card:
            return

        lowered = cleaned.lower().rstrip(".!?")
        if lowered in _SKIP_PHRASES:
            async with turn_lock:
                if not session_state.has_ended:
                    await advance_to_next_or_conclude("No problem, skipping that one.")
            return

        if source == "voice" and len(cleaned.split()) < _MIN_VOICE_WORDS:
            logger.info("Ignoring short voice utterance (%d words): '%s'", len(cleaned.split()), cleaned)
            return

        async with turn_lock:
            if session_state.has_ended or not session_state.current_card:
                return

            card = session_state.current_card
            is_follow_up_turn = session_state.follow_up_used_for_current
            cumulative_transcript = session_state.build_cumulative_transcript(cleaned)

            retrieved_context: list[str] = []
            context_retrieval_ms = 0.0
            if context_store and not context_store.is_empty:
                start_ctx = time.perf_counter()
                retrieved_context = [
                    c.text
                    for c in context_store.retrieve(f"{card.title} {card.question} {cleaned}", k=2)
                ]
                context_retrieval_ms = (time.perf_counter() - start_ctx) * 1000.0

            turn_retrieval_ms = session_state.current_retrieval_ms + context_retrieval_ms

            eval_event = await evaluator.evaluate_response(
                session_id=session_state.session_id,
                question_number=session_state.main_question_index,
                card=card,
                candidate_transcript=cumulative_transcript,
                retrieval_ms=turn_retrieval_ms,
                retrieved_context=retrieved_context,
                is_follow_up_turn=is_follow_up_turn,
            )

            session_state.record_turn_evaluation(
                candidate_transcript=cleaned,
                evaluation_event=eval_event,
                retrieval_ms=turn_retrieval_ms,
                evaluation_ms=eval_event.evaluation_ms,
            )

            await publish_event(eval_event.model_dump())

            feedback_prefix = eval_event.spoken_feedback
            if (
                not session_state.follow_up_used_for_current
                and eval_event.evaluation_status == "success"
                and eval_event.criteria
            ):
                weakest = min(eval_event.criteria, key=lambda c: c.score)
                if weakest.score <= 3:
                    follow_up_text = select_follow_up_prompt(card, eval_event)
                    if follow_up_text:
                        session_state.follow_up_used_for_current = True
                        logger.info(
                            "Asking adaptive follow-up targeting weakest criterion '%s' (score=%d/5)",
                            weakest.criterion,
                            weakest.score,
                        )
                        await announce_question(
                            question_text=follow_up_text,
                            is_follow_up=True,
                            retrieval_ms=context_retrieval_ms,
                            retrieved_context=retrieved_context,
                        )
                        spoken = f"{feedback_prefix} {follow_up_text}".strip() if feedback_prefix else follow_up_text
                        await speak(spoken)
                        return

            await advance_to_next_or_conclude(feedback_prefix)

    system_prompt = get_agent_system_prompt(
        interview_type=config.interview_type,
        level=config.level,
        target_role=config.target_role,
        focus_topic=config.focus_topic,
        current_question=first_card.question,
    )

    agent_instance = InterviewAgent(
        instructions=system_prompt,
        on_answer=handle_candidate_answer,
    )

    stt_kwargs: dict[str, Any] = {"model": settings.groq_stt_model}
    tts_kwargs: dict[str, Any] = {"model": settings.groq_tts_model, "voice": settings.groq_tts_voice}
    if settings.groq_api_key:
        stt_kwargs["api_key"] = settings.groq_api_key
        tts_kwargs["api_key"] = settings.groq_api_key

    session: Any = AgentSession(
        vad=silero.VAD.load(),
        stt=groq.STT(**stt_kwargs),
        tts=groq.TTS(**tts_kwargs),
        min_endpointing_delay=1.6,
        max_endpointing_delay=4.5,
        allow_interruptions=True,
    )
    session_holder["session"] = session

    def spawn_task(coro: Coroutine[Any, Any, None]) -> None:
        task: asyncio.Task[None] = event_loop.create_task(coro)
        background_tasks.add(task)

        def on_done(completed: asyncio.Task[None]) -> None:
            background_tasks.discard(completed)
            if completed.cancelled():
                return
            err = completed.exception()
            if err is not None:
                logger.error("Unhandled client command failure: %s", err, exc_info=err)

        task.add_done_callback(on_done)

    @ctx.room.on("data_received")
    def on_data_received(packet: rtc.DataPacket) -> None:
        try:
            payload = json.loads(packet.data.decode("utf-8"))
        except Exception:
            return
        if not isinstance(payload, dict):
            return
        msg_type = payload.get("type")

        if msg_type == "end_session":
            async def finish_early() -> None:
                async with turn_lock:
                    await conclude_session("Session ended. Your interview report is ready.")

            event_loop.call_soon_threadsafe(lambda: spawn_task(finish_early()))
        elif msg_type == "skip_question":
            async def skip_now() -> None:
                async with turn_lock:
                    if not session_state.has_ended:
                        await advance_to_next_or_conclude("Skipping to the next question.")

            event_loop.call_soon_threadsafe(lambda: spawn_task(skip_now()))
        elif msg_type == "client_text_answer":
            answer_text = str(payload.get("text") or "").strip()
            if answer_text:
                async def process_typed() -> None:
                    await publish_event(
                        TranscriptEntryEvent(speaker="candidate", text=answer_text).model_dump()
                    )
                    await handle_candidate_answer(answer_text, source="text")

                event_loop.call_soon_threadsafe(lambda: spawn_task(process_typed()))

    await session.start(
        agent=agent_instance,
        room=ctx.room,
        room_input_options=RoomInputOptions(),
    )

    greeting = (
        f"Hello! Welcome to InterviewPilot. I'm Sarah, your AI interview coach. "
        f"Today we'll run a {config.interview_type.replace('_', ' ')} interview "
        f"for a {config.level} role. Here is your first question."
    )
    await announce_question(
        retrieval_ms=initial_retrieval_ms,
        retrieved_context=initial_context,
    )
    await speak(f"{greeting} {first_card.question}")


def start_health_server() -> None:
    """Start background HTTP health check server if PORT environment variable is present."""
    port_str = os.environ.get("PORT")
    if not port_str:
        return
    try:
        port = int(port_str)
    except ValueError:
        return

    class HealthHandler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            self.send_response(200)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"status":"healthy","service":"interviewpilot-agent"}')

        def log_message(self, format: str, *args: object) -> None:
            pass

    server = HTTPServer(("0.0.0.0", port), HealthHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    logger.info("Health check HTTP server started on port %d", port)


def main() -> None:
    """Main CLI entrypoint for running the LiveKit agent worker."""
    load_dotenv()
    settings = get_settings()
    settings.validate_runtime_credentials()

    start_health_server()
    get_rag_pipeline()

    worker_opts = agents.WorkerOptions(
        entrypoint_fnc=entrypoint,
        ws_url=settings.livekit_url or None,
        api_key=settings.livekit_api_key or None,
        api_secret=settings.livekit_api_secret or None,
    )

    agents.cli.run_app(worker_opts)


if __name__ == "__main__":
    main()
