# ─────────────────────────────────────────────────────────────────────────────
# TERMINAL — production image
# Single service: FastAPI serves the built React SPA + the /api routes.
# ─────────────────────────────────────────────────────────────────────────────

# ---- Stage 1: build the React frontend ----
FROM node:20-alpine AS frontend
WORKDIR /build
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build           # → /build/dist

# ---- Stage 2: Python backend + static SPA ----
FROM python:3.11-slim
WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ ./backend/
COPY --from=frontend /build/dist ./frontend/dist

# main.py reads FRONTEND_DIST to locate the built SPA.
ENV FRONTEND_DIST=/app/frontend/dist
ENV PORT=8000
EXPOSE 8000

WORKDIR /app/backend
# Render (and most PaaS) inject $PORT at runtime; default to 8000 locally.
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT}"]
