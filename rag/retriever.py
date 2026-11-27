"""Hybrid card retriever combining local BGE dense search and Okapi BM25 via RRF."""

import logging
import time
from typing import Literal

from .context_store import bm25_rank
from .ingest import CardIngestor
from .models import ExperienceLevel, InterviewCard, InterviewCategory, RetrievedCard
from .vectorstore import VectorStoreManager

logger = logging.getLogger(__name__)

RetrievalMode = Literal["hybrid", "dense", "bm25"]


class CardRetriever:
    """Retrieves relevant rubric-backed interview cards via Hybrid RRF, Dense, or BM25."""

    def __init__(
        self,
        ingestor: CardIngestor,
        vectorstore_manager: VectorStoreManager,
    ) -> None:
        self.ingestor = ingestor
        self.vectorstore_manager = vectorstore_manager

    def _eligible_cards(
        self,
        category: InterviewCategory,
        level: ExperienceLevel | None,
        exclude: set[str],
    ) -> dict[str, InterviewCard]:
        eligible: dict[str, InterviewCard] = {}
        for card_id, card in self.ingestor.cards.items():
            if card.category != category:
                continue
            if card_id in exclude:
                continue
            if level and level not in card.levels:
                continue
            eligible[card_id] = card
        return eligible

    def retrieve_cards(
        self,
        query: str,
        category: InterviewCategory,
        level: ExperienceLevel | None = None,
        k: int = 3,
        exclude_ids: set[str] | None = None,
        mode: RetrievalMode = "hybrid",
    ) -> list[RetrievedCard]:
        """Retrieve relevant interview cards for a query context."""
        start_time = time.perf_counter()
        exclude = set(exclude_ids or ())
        eligible = self._eligible_cards(category=category, level=level, exclude=exclude)
        if not eligible or k <= 0:
            return []

        dense_ranks: dict[str, int] = {}
        dense_scores: dict[str, float] = {}
        if mode in ("hybrid", "dense"):
            results = self.vectorstore_manager.search(
                query=query,
                category=category,
                k=max(k * 4, len(self.ingestor.cards)),
            )
            rank = 1
            for doc, score in results:
                card_id = doc.metadata.get("card_id")
                if not isinstance(card_id, str) or card_id not in eligible or card_id in dense_ranks:
                    continue
                dense_ranks[card_id] = rank
                dense_scores[card_id] = float(score)
                rank += 1

        bm25_ranks: dict[str, int] = {}
        bm25_scores: dict[str, float] = {}
        if mode in ("hybrid", "bm25"):
            bm25_results = bm25_rank(
                query=query,
                documents=[(cid, card.get_embedding_text()) for cid, card in eligible.items()],
            )
            for rank_idx, (card_id, score) in enumerate(bm25_results, start=1):
                if score > 0:
                    bm25_ranks[card_id] = rank_idx
                    bm25_scores[card_id] = score

        ranked_ids: list[tuple[str, float]] = []
        if mode == "dense":
            ranked_ids = [
                (cid, dense_scores[cid])
                for cid, _ in sorted(dense_ranks.items(), key=lambda item: item[1])
            ]
        elif mode == "bm25":
            ranked_ids = [
                (cid, bm25_scores[cid])
                for cid, _ in sorted(bm25_ranks.items(), key=lambda item: item[1])
            ]
        else:
            rrf_k = 60.0
            fused: list[tuple[str, float]] = []
            for card_id in eligible:
                rrf_score = 0.0
                if card_id in dense_ranks:
                    rrf_score += 1.0 / (rrf_k + dense_ranks[card_id])
                if card_id in bm25_ranks:
                    rrf_score += 1.0 / (rrf_k + bm25_ranks[card_id])
                if rrf_score > 0:
                    fused.append((card_id, round(rrf_score, 6)))
            fused.sort(key=lambda item: item[1], reverse=True)
            ranked_ids = fused

        retrieved: list[RetrievedCard] = []
        used: set[str] = set()
        for rank_idx, (card_id, score) in enumerate(ranked_ids[:k], start=1):
            retrieved.append(
                RetrievedCard(
                    card=eligible[card_id],
                    rank=rank_idx,
                    score=float(score),
                    retrieval_mode=mode,
                )
            )
            used.add(card_id)

        if len(retrieved) < k:
            next_rank = len(retrieved) + 1
            for card_id, card in eligible.items():
                if card_id in used:
                    continue
                retrieved.append(
                    RetrievedCard(
                        card=card,
                        rank=next_rank,
                        score=0.0,
                        retrieval_mode=mode,
                    )
                )
                used.add(card_id)
                next_rank += 1
                if len(retrieved) >= k:
                    break

        elapsed_ms = (time.perf_counter() - start_time) * 1000.0
        logger.info(
            "Retrieved %d cards (%s) for category='%s', level='%s' in %.2fms",
            len(retrieved),
            mode,
            category,
            level,
            elapsed_ms,
        )
        return retrieved
