FROM node:22-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend .
RUN npm run build

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS runtime
WORKDIR /app
ENV PYTHONUNBUFFERED=1
RUN useradd --create-home app && mkdir data && chown -R app:app /app
USER app
COPY --chown=app:app pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev
COPY --chown=app:app backend ./backend
COPY --chown=app:app --from=frontend-build /app/frontend/out ./frontend/out
EXPOSE 8000
CMD ["uv", "run", "--no-dev", "uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
