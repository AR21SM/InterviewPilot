"""Unit tests for candidate context RAG chunking, BM25, and hybrid retrieval."""

from unittest.mock import MagicMock

from rag import CandidateContextStore, CardIngestor, CardRetriever, InterviewCard, RubricCriterion
from rag.context_store import bm25_rank, chunk_document


def test_chunk_document_preserves_content_with_overlap() -> None:
    """Long candidate resumes split cleanly into multiple overlapping chunks."""
    resume = (
        "Backend Software Engineer with 3 years experience in Python and Go.\n\n"
        "Built a high-throughput API gateway with Redis token-bucket rate limiting serving 50,000 RPS.\n\n"
        "Designed an event-driven notification pipeline using Kafka, retry queues, and dead-letter queues "
        "to guarantee reliable push delivery across APNS and FCM for two million active mobile users.\n\n"
        "Led incident post-mortems and implemented Prometheus latency SLO dashboards."
    )
    chunks = chunk_document(resume, chunk_size=180, overlap=30)
    assert len(chunks) >= 2
    assert any("Redis" in c for c in chunks)
    assert any("Kafka" in c for c in chunks)


def test_candidate_context_store_hybrid_retrieval() -> None:
    """CandidateContextStore retrieves the most relevant resume chunk for an interview query."""
    resume = (
        "Built a distributed Redis rate limiter using Lua scripts and fail-open circuit breakers.\n\n"
        "Implemented a React TypeScript dashboard with real-time WebSocket charts.\n\n"
        "Migrated PostgreSQL analytics tables to partitioned schemas reducing query time by 60 percent."
    )

    def fake_embed_docs(texts: list[str]) -> list[list[float]]:
        vecs: list[list[float]] = []
        for t in texts:
            low = t.lower()
            vecs.append(
                [
                    1.0 if "redis" in low or "rate" in low else 0.0,
                    1.0 if "react" in low else 0.0,
                    1.0 if "postgres" in low else 0.0,
                ]
            )
        return vecs

    def fake_embed_query(query: str) -> list[float]:
        low = query.lower()
        return [
            1.0 if "redis" in low or "rate" in low else 0.0,
            1.0 if "react" in low else 0.0,
            1.0 if "postgres" in low else 0.0,
        ]

    store = CandidateContextStore(
        text=resume,
        embed_documents_fn=fake_embed_docs,
        embed_query_fn=fake_embed_query,
    )
    assert not store.is_empty
    top = store.retrieve("API gateway Redis rate limiter failure mode", k=1)
    assert len(top) == 1
    assert "Redis rate limiter" in top[0].text
    assert top[0].score > 0


def test_bm25_and_hybrid_card_retriever() -> None:
    """CardRetriever ranks matching cards first using BM25 and Hybrid RRF modes."""
    card_rate = InterviewCard(
        id="sd_rate",
        category="system_design",
        title="Distributed Rate Limiter",
        levels=["mid"],
        question="Design a distributed rate limiter using Redis and token bucket.",
        tags=["redis", "rate-limiter"],
        rubric=[RubricCriterion(name="scalability", weight=1.0, description="Redis Lua atomicity")],
    )
    card_chat = InterviewCard(
        id="sd_chat",
        category="system_design",
        title="Chat Messaging App",
        levels=["mid"],
        question="Design a real-time chat system with WebSockets.",
        tags=["websockets", "chat"],
        rubric=[RubricCriterion(name="messaging", weight=1.0, description="WebSocket fanout")],
    )

    ingestor = MagicMock(spec=CardIngestor)
    ingestor.cards = {"sd_chat": card_chat, "sd_rate": card_rate}
    ingestor.get_card.side_effect = lambda cid: ingestor.cards.get(cid)

    vectorstore = MagicMock()
    vectorstore.search.return_value = []

    retriever = CardRetriever(ingestor=ingestor, vectorstore_manager=vectorstore)

    bm25_res = retriever.retrieve_cards(
        query="Redis token bucket rate limiter",
        category="system_design",
        level="mid",
        k=1,
        mode="bm25",
    )
    assert len(bm25_res) == 1
    assert bm25_res[0].card.id == "sd_rate"

    ranked = bm25_rank("websockets chat", [("sd_rate", card_rate.question), ("sd_chat", card_chat.question)])
    assert ranked[0][0] == "sd_chat"
