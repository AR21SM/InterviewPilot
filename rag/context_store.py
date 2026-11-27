"""Session-scoped candidate document RAG for resume and job description grounding."""

from __future__ import annotations

import math
import re
from collections import Counter
from collections.abc import Callable

import numpy as np

from .models import ContextChunk
from .vectorstore import get_local_embeddings

_TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9+#._-]*")
_STOPWORDS = frozenset(
    {
        "the",
        "and",
        "for",
        "with",
        "that",
        "this",
        "from",
        "into",
        "your",
        "have",
        "will",
        "are",
        "was",
        "were",
        "been",
        "about",
        "using",
        "used",
        "work",
        "experience",
    }
)


def tokenize(text: str) -> list[str]:
    """Tokenize text into normalized lowercase terms for BM25 lexical matching."""
    return [tok for tok in _TOKEN_RE.findall(text.lower()) if len(tok) > 1 and tok not in _STOPWORDS]


def chunk_document(text: str, chunk_size: int = 360, overlap: int = 60) -> list[str]:
    """Split candidate resume or job description text into overlapping semantic chunks."""
    cleaned = re.sub(r"\r\n?", "\n", text).strip()
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", cleaned) if p.strip()]
    units: list[str] = []
    for para in paragraphs:
        if len(para) <= chunk_size:
            units.append(para)
        else:
            lines = [ln.strip() for ln in para.splitlines() if ln.strip()]
            for line in lines:
                if len(line) <= chunk_size:
                    units.append(line)
                else:
                    sentences = re.split(r"(?<=[.!?])\s+", line)
                    units.extend(s.strip() for s in sentences if s.strip())

    chunks: list[str] = []
    current = ""
    for unit in units:
        if not current:
            current = unit
        elif len(current) + 1 + len(unit) <= chunk_size:
            current = f"{current}\n{unit}"
        else:
            chunks.append(current)
            tail = current[-overlap:].strip() if overlap > 0 and len(current) > overlap else ""
            current = f"{tail} {unit}".strip() if tail else unit
    if current:
        chunks.append(current)

    deduped: list[str] = []
    seen: set[str] = set()
    for ch in chunks:
        norm = ch.strip()
        if norm and norm not in seen:
            seen.add(norm)
            deduped.append(norm)
    return deduped


def bm25_rank(
    query: str,
    documents: list[tuple[str, str]],
    k1: float = 1.5,
    b: float = 0.75,
) -> list[tuple[str, float]]:
    """Compute Okapi BM25 scores for a query against (doc_id, text) pairs."""
    if not documents:
        return []

    query_tokens = tokenize(query)
    if not query_tokens:
        return [(doc_id, 0.0) for doc_id, _ in documents]

    tokenized_docs = [(doc_id, tokenize(text)) for doc_id, text in documents]
    n_docs = len(tokenized_docs)
    avgdl = sum(len(toks) for _, toks in tokenized_docs) / max(1, n_docs)

    doc_freq: Counter[str] = Counter()
    for _, toks in tokenized_docs:
        for term in set(toks):
            doc_freq[term] += 1

    scored: list[tuple[str, float]] = []
    for doc_id, toks in tokenized_docs:
        tf = Counter(toks)
        dl = len(toks)
        score = 0.0
        for term in query_tokens:
            df = doc_freq.get(term, 0)
            if df == 0:
                continue
            idf = math.log((n_docs - df + 0.5) / (df + 0.5) + 1.0)
            freq = tf.get(term, 0)
            if freq == 0:
                continue
            denom = freq + k1 * (1.0 - b + b * (dl / max(1.0, avgdl)))
            score += idf * (freq * (k1 + 1.0)) / denom
        scored.append((doc_id, score))

    scored.sort(key=lambda item: item[1], reverse=True)
    return scored


class CandidateContextStore:
    """In-memory hybrid vector + BM25 retriever over a candidate's resume or job description."""

    def __init__(
        self,
        text: str,
        embedding_model: str = "BAAI/bge-small-en-v1.5",
        embed_documents_fn: Callable[[list[str]], list[list[float]]] | None = None,
        embed_query_fn: Callable[[str], list[float]] | None = None,
    ) -> None:
        self.raw_text = text.strip()
        self.chunks: list[ContextChunk] = []
        self._chunk_vectors: np.ndarray | None = None
        self._embed_query_fn = embed_query_fn

        raw_chunks = chunk_document(self.raw_text)
        if not raw_chunks:
            return

        for idx, chunk_text in enumerate(raw_chunks, start=1):
            self.chunks.append(
                ContextChunk(
                    chunk_id=f"ctx_{idx:02d}",
                    text=chunk_text,
                    source="context",
                    score=0.0,
                )
            )

        try:
            if embed_documents_fn is None or embed_query_fn is None:
                embeddings = get_local_embeddings(embedding_model)
                embed_documents_fn = embeddings.embed_documents
                self._embed_query_fn = embeddings.embed_query

            vectors = np.asarray(
                embed_documents_fn([c.text for c in self.chunks]),
                dtype=np.float32,
            )
            norms = np.linalg.norm(vectors, axis=1, keepdims=True)
            norms = np.where(norms == 0, 1.0, norms)
            self._chunk_vectors = vectors / norms
        except Exception:
            self._chunk_vectors = None

    @property
    def is_empty(self) -> bool:
        """Return whether the store has any indexed candidate chunks."""
        return len(self.chunks) == 0

    def retrieve(self, query: str, k: int = 2) -> list[ContextChunk]:
        """Retrieve top-k candidate context chunks using Hybrid Dense + BM25 RRF."""
        if not self.chunks or k <= 0:
            return []

        if not query.strip():
            return self.chunks[:k]

        bm25_scores = bm25_rank(
            query,
            [(c.chunk_id, c.text) for c in self.chunks],
        )
        bm25_ranks = {doc_id: rank for rank, (doc_id, score) in enumerate(bm25_scores, start=1) if score > 0}

        dense_ranks: dict[str, int] = {}
        if self._chunk_vectors is not None and self._embed_query_fn is not None:
            try:
                q_vec = np.asarray(self._embed_query_fn(query), dtype=np.float32)
                q_norm = float(np.linalg.norm(q_vec))
                if q_norm > 0:
                    q_vec = q_vec / q_norm
                    sims = self._chunk_vectors @ q_vec
                    order = np.argsort(-sims)
                    for rank_idx, chunk_idx in enumerate(order, start=1):
                        dense_ranks[self.chunks[int(chunk_idx)].chunk_id] = rank_idx
            except Exception:
                dense_ranks = {}

        rrf_k = 60.0
        scored_chunks: list[ContextChunk] = []
        for chunk in self.chunks:
            score = 0.0
            if chunk.chunk_id in dense_ranks:
                score += 1.0 / (rrf_k + dense_ranks[chunk.chunk_id])
            if chunk.chunk_id in bm25_ranks:
                score += 1.0 / (rrf_k + bm25_ranks[chunk.chunk_id])
            scored_chunks.append(chunk.model_copy(update={"score": round(score, 4)}))

        scored_chunks.sort(key=lambda c: c.score, reverse=True)
        return scored_chunks[:k]

    def build_retrieval_query(self, fallback_query: str) -> str:
        """Construct a concise query combining fallback query and key candidate context."""
        if not self.raw_text:
            return fallback_query
        snippet = self.raw_text[:500].replace("\n", " ")
        return f"{fallback_query} {snippet}".strip()
