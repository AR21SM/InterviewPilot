# InterviewPilot

> Real-time voice and text mock interview coach with Hybrid RAG (BGE + BM25 RRF), per-session PDF Resume/JD grounding, deterministic weighted rubric scoring, and downloadable PDF reports.

InterviewPilot conducts mock software engineering interviews over LiveKit WebRTC with a built-in typed answer bar and scratchpad for quiet or noisy environments. Candidate responses are evaluated against question-specific weighted rubrics into strict Pydantic schemas, scored deterministically in Python, and streamed live to a Next.js studio with downloadable multi-page PDF reports.

---

## Architecture

```text
Browser / Next.js Studio
 ├── Setup Modal (Track, Level, Role, Optional PDF Resume / JD Upload)
 ├── Live WebRTC Voice (LiveKit) + Typed Answer + Notes Scratchpad
 └── Ephemeral Session Report Modal + PDF Export (jsPDF)
      │
      ▼
LiveKit Cloud (Audio + Reliable JSON Data Channel)
      │
      ▼
Python Voice Agent (Single-Brain InterviewAgent)
 ├── Silero VAD + Groq Whisper STT (whisper-large-v3-turbo)
 ├── Hybrid Card RAG (Local BGE Embeddings + Okapi BM25 via RRF)
 ├── Per-Session Candidate Context RAG (Resume / JD Chunks)
 ├── Structured Evaluator (Groq openai/gpt-oss-120b + JSON Fallback Retry)
 ├── Deterministic Python Weighted Scorer (1-10 Scale)
 ├── Cumulative Follow-Up State Machine (Initial + Follow-Up Re-Scoring)
 └── Groq Orpheus TTS (canopylabs/orpheus-v1-english + Text Fallback)
```

---

## Key Features

- **Single-Brain Voice Orchestration**: Uses `InterviewAgent.on_user_turn_completed` with `StopResponse`, generous endpointing (`1.6s-4.5s`), and a 4-word noise guard so the interviewer never talks over herself or scores short pauses.
- **Voice + Text + Scratchpad**: Speak naturally over LiveKit WebRTC, or type answers and scratchpad notes directly into the same evaluation pipeline.
- **Two-Layer Hybrid RAG**:
  - **Knowledge Base Retrieval**: Combines local BGE dense search (`BAAI/bge-small-en-v1.5` in ChromaDB) with Okapi BM25 via Reciprocal Rank Fusion (RRF) across 18 rubric-backed cards (Behavioral, Technical Reasoning, System Design).
  - **PDF Resume / Job Description Grounding**: Upload a `.pdf` resume (parsed via `unpdf`) or paste a job description; InterviewPilot chunks and indexes it in session memory to tailor question selection and follow-up probes.
- **Deterministic Weighted Scoring**: Groq evaluates each rubric criterion on a `1-5` scale with verbatim transcript quotes (with automatic `json_object` retry fallback); Python computes the weighted `1-10` score enforcing the full rubric denominator.
- **Cumulative Follow-Ups**: If any criterion scores `<= 3/5`, the interviewer asks one targeted follow-up and re-evaluates the combined initial + follow-up response holistically so filling a gap improves the score.
- **Clean PDF Reports & Ephemeral Sessions**: Finish early or complete all questions to inspect the criterion-by-criterion summary and download a formatted A4 PDF report. No session history is persisted after closing.

---

## Measured Retrieval Quality (50-Case Ablation)

Evaluated across 50 test cases (including 15 paraphrased, zero-keyword-overlap resume and scenario queries):

| Mode | Hit@1 | Hit@3 | MRR | Mean Latency | p95 Latency |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BM25 Only** | 86.00% | 100.00% | 0.9233 | 0.73 ms | 0.98 ms |
| **Dense Only (BGE)** | 90.00% | 98.00% | 0.9400 | 22.68 ms | 25.28 ms |
| **Hybrid RRF (BGE + BM25)** | **92.00%** | **100.00%** | **0.9567** | **20.98 ms** | **25.42 ms** |

*Reproduce locally using `uv run python scripts/evaluate_retrieval.py`.*

---

## Project Structure

```text
InterviewPilot/
├── agent/        # Single-brain LiveKit voice worker, structured evaluator, session state
├── rag/          # Card ingestion, ChromaDB BGE vectorstore, BM25 + RRF hybrid retriever, resume/JD context store
├── knowledge/    # 18 structured rubric-backed JSON interview cards (6 per track)
├── evals/        # 50-case retrieval benchmark cases and ablation output
├── scripts/      # Retrieval ablation benchmark runner
├── tests/        # Pytest unit test suite
├── frontend/     # Next.js 16 landing page, session/PDF APIs, and live interview studio
├── Dockerfile    # Production container with pre-cached BGE model weights
└── .github/      # CI workflow (Ruff, Mypy, Pytest, ESLint, TypeScript, Next.js build)
```

---

## Setup & Local Execution

### 1. Environment Configuration

Copy `.env.example` to `.env`:

```env
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your_livekit_api_key
LIVEKIT_API_SECRET=your_livekit_api_secret

GROQ_API_KEY=your_groq_api_key
GROQ_LLM_MODEL=openai/gpt-oss-120b
GROQ_STT_MODEL=whisper-large-v3-turbo
GROQ_TTS_MODEL=canopylabs/orpheus-v1-english
GROQ_TTS_VOICE=autumn

EMBEDDING_MODEL=BAAI/bge-small-en-v1.5
CHROMA_PERSIST_DIR=./data/chroma
```

### 2. Backend Setup (Python)

```bash
uv sync --extra dev
uv run python -m agent.main start
```

### 3. Frontend Setup (Next.js)

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000` to configure and start a session.

---

## Tests & Quality Checks

```bash
uv run ruff check .
uv run mypy agent/config.py agent/models.py agent/session_state.py agent/evaluator.py agent/llm_provider.py agent/main.py rag/models.py rag/ingest.py rag/vectorstore.py rag/context_store.py rag/retriever.py tests/test_cards.py tests/test_config.py tests/test_evaluator.py tests/test_retriever.py tests/test_session_state.py tests/test_context_rag.py
uv run pytest

cd frontend
npm run lint
npm run typecheck
npm run build
```

---

## Known Limitations

- **Ephemeral Sessions**: Active session state lives in worker memory and is cleared when the session ends; export the PDF report before leaving.
- **Verbal Technical Mode**: Technical reasoning evaluates spoken data structure selection, Big-O analysis, and edge cases rather than executing code in an IDE sandbox.
- **Intern System Design Pool**: Only 1 System Design card currently targets `intern` level (`url_shortener`); the worker automatically adjusts the session length to available matching cards.

---

## License

MIT License. See [LICENSE](file:///c:/dev_active/InterviewPilot/LICENSE).
