FROM python:3.11-slim

WORKDIR /app

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

COPY pyproject.toml uv.lock README.md ./

RUN uv sync --frozen --no-dev

COPY agent/ ./agent/
COPY rag/ ./rag/
COPY knowledge/ ./knowledge/

ENV PYTHONUNBUFFERED=1

RUN uv run python -c "from rag.vectorstore import get_local_embeddings; get_local_embeddings()"

CMD ["uv", "run", "python", "-m", "agent.main", "start"]
