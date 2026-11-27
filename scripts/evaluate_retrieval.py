"""InterviewPilot - Retrieval Evaluation & Ablation Benchmark Script."""

import json
import logging
import time
from pathlib import Path
from typing import Any

import numpy as np

from rag import CardIngestor, CardRetriever, RetrievalMode, VectorStoreManager

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def _run_mode(
    retriever: CardRetriever,
    cases: list[dict[str, Any]],
    mode: RetrievalMode,
) -> dict[str, Any]:
    hits_at_1 = 0
    hits_at_3 = 0
    reciprocal_ranks: list[float] = []
    latencies: list[float] = []

    for case in cases:
        query = case["query"]
        category = case["category"]
        level = case.get("level")
        expected_ids = set(case["expected_card_ids"])

        start_time = time.perf_counter()
        retrieved = retriever.retrieve_cards(
            query=query,
            category=category,
            level=level,
            k=3,
            mode=mode,
        )
        elapsed_ms = (time.perf_counter() - start_time) * 1000.0
        latencies.append(elapsed_ms)

        retrieved_ids = [rc.card.id for rc in retrieved]

        if retrieved_ids and retrieved_ids[0] in expected_ids:
            hits_at_1 += 1
        if any(rid in expected_ids for rid in retrieved_ids[:3]):
            hits_at_3 += 1

        rr = 0.0
        for rank_idx, rid in enumerate(retrieved_ids, start=1):
            if rid in expected_ids:
                rr = 1.0 / rank_idx
                break
        reciprocal_ranks.append(rr)

    total = len(cases)
    return {
        "total_cases": total,
        "hit_at_1_pct": round((hits_at_1 / total) * 100.0, 2) if total else 0.0,
        "hit_at_3_pct": round((hits_at_3 / total) * 100.0, 2) if total else 0.0,
        "mrr": round(float(np.mean(reciprocal_ranks)), 4) if reciprocal_ranks else 0.0,
        "mean_latency_ms": round(float(np.mean(latencies)), 2) if latencies else 0.0,
        "p95_latency_ms": round(float(np.percentile(latencies, 95)), 2) if latencies else 0.0,
    }


def evaluate_retrieval(
    cases_path: str = "evals/retrieval_cases.jsonl",
    output_path: str = "evals/latest_results.json",
) -> dict[str, Any]:
    """Run retrieval ablation benchmark comparing BM25, Dense BGE, and Hybrid RRF."""
    ingestor = CardIngestor()
    cards = ingestor.load_cards()

    vectorstore = VectorStoreManager()
    vectorstore.index_cards(list(cards.values()))
    retriever = CardRetriever(ingestor=ingestor, vectorstore_manager=vectorstore)

    cases_file = Path(cases_path)
    if not cases_file.exists():
        raise FileNotFoundError(f"Test cases file not found: {cases_path}")

    cases: list[dict[str, Any]] = []
    with cases_file.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                cases.append(json.loads(line))

    modes: tuple[RetrievalMode, ...] = ("bm25", "dense", "hybrid")
    ablation = {mode: _run_mode(retriever, cases, mode) for mode in modes}

    hybrid = ablation["hybrid"]
    results: dict[str, Any] = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "total_cases": hybrid["total_cases"],
        "hit_at_1_pct": hybrid["hit_at_1_pct"],
        "hit_at_3_pct": hybrid["hit_at_3_pct"],
        "mrr": hybrid["mrr"],
        "mean_latency_ms": hybrid["mean_latency_ms"],
        "p95_latency_ms": hybrid["p95_latency_ms"],
        "ablation": ablation,
    }

    out_file = Path(output_path)
    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(results, indent=2), encoding="utf-8")

    print("\n" + "=" * 62)
    print("       RETRIEVAL ABLATION BENCHMARK (BM25 vs DENSE vs RRF)")
    print("=" * 62)
    for mode in modes:
        m = ablation[mode]
        print(
            f"{mode.upper():<8} | Hit@1: {m['hit_at_1_pct']:6.2f}% | "
            f"Hit@3: {m['hit_at_3_pct']:6.2f}% | MRR: {m['mrr']:.4f} | "
            f"Mean: {m['mean_latency_ms']:5.2f}ms | p95: {m['p95_latency_ms']:5.2f}ms"
        )
    print("=" * 62 + "\n")

    return results


if __name__ == "__main__":
    evaluate_retrieval()
