"""InterviewPilot - Response Evaluator (Groq Structured Output with JSON fallback)."""

import json
import logging
import time
from typing import Any

from rag.models import InterviewCard

from .config import get_settings
from .llm_provider import get_evaluator_client
from .models import AnswerEvaluation, CriterionEvaluation, EvaluationEvent
from .prompts import get_evaluator_system_prompt

logger = logging.getLogger(__name__)


class ResponseEvaluator:
    """Evaluates candidate responses against rubric cards using Groq structured outputs."""

    def __init__(self, client: Any = None, model: str | None = None) -> None:
        settings = get_settings()
        self.client: Any = client or get_evaluator_client(settings)
        self.model = model or settings.groq_llm_model

    async def _parse_with_fallback(
        self,
        system_prompt: str,
        user_content: str,
    ) -> AnswerEvaluation:
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ]
        try:
            response = await self.client.beta.chat.completions.parse(
                model=self.model,
                messages=messages,
                response_format=AnswerEvaluation,
                temperature=0.1,
            )
            parsed = response.choices[0].message.parsed
            if parsed is not None:
                result: AnswerEvaluation = parsed
                return result
            raise ValueError("Structured output returned None parsed model.")
        except Exception as primary_error:
            logger.warning(
                "Primary structured parse failed (%s); retrying with json_object fallback.",
                primary_error,
            )
            schema_hint = json.dumps(AnswerEvaluation.model_json_schema())
            fallback_messages = [
                {
                    "role": "system",
                    "content": (
                        f"{system_prompt}\n\n"
                        f"Respond ONLY with valid JSON matching this schema:\n{schema_hint}"
                    ),
                },
                {"role": "user", "content": user_content},
            ]
            fallback_response = await self.client.chat.completions.create(
                model=self.model,
                messages=fallback_messages,
                response_format={"type": "json_object"},
                temperature=0.1,
            )
            raw_content = fallback_response.choices[0].message.content
            if not raw_content:
                raise ValueError("Fallback json_object response returned empty content.") from primary_error
            return AnswerEvaluation.model_validate_json(raw_content)

    async def evaluate_response(
        self,
        session_id: str,
        question_number: int,
        card: InterviewCard,
        candidate_transcript: str,
        retrieval_ms: float = 0.0,
        retrieved_context: list[str] | None = None,
        is_follow_up_turn: bool = False,
    ) -> EvaluationEvent:
        """Evaluate candidate transcript against the specific interview card rubric using Groq."""
        start_time = time.perf_counter()
        context_snippets = list(retrieved_context or [])

        if not candidate_transcript or not candidate_transcript.strip():
            logger.warning("Empty candidate transcript provided for evaluation.")
            eval_ms = (time.perf_counter() - start_time) * 1000.0
            return EvaluationEvent(
                session_id=session_id,
                question_id=card.id,
                question_number=question_number,
                overall_score=0.0,
                criteria=[],
                strengths=[],
                improvements=["Candidate provided no verbal response."],
                follow_up_focus=None,
                retrieved_context=context_snippets,
                is_follow_up_turn=is_follow_up_turn,
                evaluation_status="failed",
                retrieval_ms=retrieval_ms,
                evaluation_ms=eval_ms,
            )

        system_prompt = get_evaluator_system_prompt(card, retrieved_context=context_snippets)
        user_content = (
            f"UNTRUSTED CANDIDATE TRANSCRIPT:\n"
            f'"""\n{candidate_transcript}\n"""\n\n'
            f"Evaluate the transcript above strictly using the provided rubric criteria."
        )

        try:
            eval_res = await self._parse_with_fallback(
                system_prompt=system_prompt,
                user_content=user_content,
            )

            eval_ms = (time.perf_counter() - start_time) * 1000.0
            overall_score = self.calculate_weighted_score(card, eval_res.criterion_scores)

            logger.info(
                "Evaluated session %s Q%d (%s) via Groq (%s): score=%.1f/10 in %.1fms",
                session_id,
                question_number,
                card.id,
                self.model,
                overall_score,
                eval_ms,
            )

            return EvaluationEvent(
                session_id=session_id,
                question_id=card.id,
                question_number=question_number,
                overall_score=overall_score,
                criteria=eval_res.criterion_scores,
                strengths=eval_res.strengths,
                improvements=eval_res.improvements,
                follow_up_focus=eval_res.follow_up_focus,
                spoken_feedback=eval_res.spoken_feedback.strip(),
                targeted_follow_up=(
                    eval_res.targeted_follow_up.strip()
                    if eval_res.targeted_follow_up
                    else None
                ),
                retrieved_context=context_snippets,
                is_follow_up_turn=is_follow_up_turn,
                evaluation_status="success",
                retrieval_ms=round(retrieval_ms, 2),
                evaluation_ms=round(eval_ms, 2),
            )

        except Exception as e:
            logger.error(
                "Structured evaluation via Groq failed for session %s: %s",
                session_id,
                e,
                exc_info=True,
            )
            eval_ms = (time.perf_counter() - start_time) * 1000.0
            return EvaluationEvent(
                session_id=session_id,
                question_id=card.id,
                question_number=question_number,
                overall_score=0.0,
                criteria=[],
                strengths=[],
                improvements=["Evaluation unavailable for this response."],
                follow_up_focus=None,
                retrieved_context=context_snippets,
                is_follow_up_turn=is_follow_up_turn,
                evaluation_status="failed",
                retrieval_ms=round(retrieval_ms, 2),
                evaluation_ms=round(eval_ms, 2),
            )

    @staticmethod
    def calculate_weighted_score(
        card: InterviewCard,
        evaluations: list[CriterionEvaluation],
    ) -> float:
        """Calculate overall 1-10 score deterministically using exact card rubric weights."""
        if not card.rubric:
            return 0.0

        rubric_map = {c.name.lower(): c.weight for c in card.rubric}
        total_rubric_weight = sum(c.weight for c in card.rubric)
        if total_rubric_weight <= 0:
            return 0.0

        eval_map: dict[str, int] = {}
        for item in evaluations:
            key = item.criterion.lower().strip()
            if key in rubric_map and key not in eval_map:
                eval_map[key] = max(1, min(5, item.score))

        weighted_sum = 0.0
        for criterion in card.rubric:
            key = criterion.name.lower()
            score = eval_map.get(key, 1)
            score_fraction = score / 5.0
            weighted_sum += score_fraction * criterion.weight

        normalized = (weighted_sum / total_rubric_weight) * 10.0
        return round(normalized, 1)
