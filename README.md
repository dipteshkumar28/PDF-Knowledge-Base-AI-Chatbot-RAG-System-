# PDF-Knowledge-Base-AI-Chatbot-RAG-System

A microservice application where an admin uploads PDF documents that become an AI chatbot's
knowledge base. Public users ask questions and get answers grounded in those documents, with
cited sources and auto-generated follow-up questions.

```
frontend/    Next.js (App Router) + TypeScript + Tailwind + shadcn-style UI
backend/     Node.js + Express + TypeScript — REST API, auth, MongoDB, Redis bridge
python-ai/   Python + FastAPI + LangChain + LangGraph — RAG pipeline, FAISS vector store
shared/      Shared TypeScript type contracts (reference only)
```

## Architecture

The Node backend and Python AI service **never** call each other directly. All AI traffic
crosses through Redis Pub/Sub, both ways.

```
┌────────────┐        HTTP/SSE        ┌──────────────┐
│  Frontend  │ ─────────────────────► │   Backend    │
│  (Next.js) │ ◄───────────────────── │  (Express)   │
└────────────┘                        └──────┬───────┘
                                              │ publish ai:request
                                              │ publish ai:document
                                              ▼
                                       ┌──────────────┐
                                       │    Redis     │
                                       │   Pub/Sub    │
                                       └──────┬───────┘
                                              │ subscribe
                                              ▼
                                       ┌──────────────┐
                                       │  Python AI   │
                                       │  (FastAPI +  │
                                       │  LangChain + │
                                       │  LangGraph)  │
                                       └──────┬───────┘
                          publish ai:response │  publish ai:document:status
                          (chunk/final/error) │
                                              ▼
                                       back through Redis to Backend → Frontend

                    ┌───────────┐      ┌────────────┐
                    │  MongoDB  │      │   FAISS    │
                    │ (metadata,│      │  (vectors, │
                    │  users,   │      │  on disk,  │
                    │  chats)   │      │  persisted)│
                    └───────────┘      └────────────┘
```

**LangGraph workflow** (`python-ai/app/graph/workflow.py`), run once per question:

```
Receive Question → Retrieve Context → Generate Answer → Generate Suggested Questions → Return Response
```

`Generate Answer` streams tokens from Gemini and republishes each token immediately as an
`ai:response` "chunk" message, so the backend can forward live streaming text to the browser
over Server-Sent Events — while the whole hop still goes exclusively through Redis Pub/Sub.

### Redis channels

| Channel               | Publisher  | Subscriber | Purpose                                   |
|------------------------|------------|------------|--------------------------------------------|
| `ai:request`           | Backend    | Python AI  | Ask a question (`correlationId`, question, history) |
| `ai:response`          | Python AI  | Backend    | `chunk` / `final` / `error` messages, matched by `correlationId` |
| `ai:document`          | Backend    | Python AI  | `process` / `reprocess` / `delete` a document |
| `ai:document:status`   | Python AI  | Backend    | Ingestion result: `completed` / `failed` / `empty` |

## Quick start (Docker — recommended)

1. Copy env files and fill in your Gemini API key:
   ```bash
   cp backend/.env.example backend/.env
   cp python-ai/.env.example python-ai/.env
   cp frontend/.env.example frontend/.env
   # edit python-ai/.env and set GEMINI_API_KEY=...
   ```
2. Build and start everything:
   ```bash
   docker compose up --build
   ```
3. Open:
   - Public chat: http://localhost:3000/chat
   - Admin panel: http://localhost:3000/admin/signup (create the first admin account)
   - Backend health: http://localhost:5000/health
   - AI service health: http://localhost:8000/health

Uploaded PDFs and the FAISS index persist in Docker volumes (`backend_uploads`,
`./python-ai/vector_store`), so data survives restarts.

## Running services individually (local dev, no Docker)

Requires Node 20+, Python 3.11+, a local MongoDB, and a local Redis.

> **Important:** The `.env.example` files contain Docker hostnames (`redis`, `mongo`) by
> default. For local dev you must use `localhost` instead. Each `.env.example` has comments
> showing which lines to swap.

```bash
# Terminal 1 — backend
cd backend
cp .env.example .env
# Edit .env:  MONGO_URI=mongodb://localhost:27017/kb_chatbot
#             REDIS_URL=redis://localhost:6379
npm install
npm run dev
 
# Terminal 2 — AI service
cd python-ai
cp .env.example .env
# Edit .env:  REDIS_URL=redis://localhost:6379
#             GEMINI_API_KEY=your_key_here
python3 -m venv .venv && .venv\Scripts\activate  
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 3 — frontend
cd frontend
cp .env.example .env
npm install
npm run dev
```

Make sure **MongoDB** and **Redis** are running locally before starting the services:
- MongoDB: https://www.mongodb.com/try/download/community
- Redis (Windows): https://github.com/microsoftarchive/redis/releases  
  or use WSL2: `sudo apt install redis-server && redis-server`

## Getting a Gemini API key

Create a key at https://aistudio.google.com/apikey and set it as `GEMINI_API_KEY` in
`python-ai/.env`. The chat model defaults to `gemini-3.5-flash-lite`
(`GEMINI_MODEL` in `python-ai/.env`); embeddings use `models/text-embedding-004`
(`GEMINI_EMBEDDING_MODEL`). Both are overridable if your key has access to different models.

## Beyond the knowledge base

Questions unrelated to the uploaded documents (e.g. "what is the capital of India", general
current-events questions) are still answered — the AI service scores retrieved chunks by cosine
relevance (`RETRIEVAL_RELEVANCE_THRESHOLD` in `python-ai/.env`, default `0.55`); below that
threshold it answers from the model's own general knowledge instead of the knowledge base, and
simply omits source citations for that turn.

## Chat history (public chat)

The public chat has no login, so conversations are tracked by browser: a **New Chat** button
starts a fresh session, and every session appears under **All Chat History** in the left sidebar
(session list persisted in `localStorage`; full transcripts persisted server-side in MongoDB via
`GET /api/chat/history/:sessionId`, which the UI calls when you reopen a past chat).

## Admin identity in the header

Once signed in, the top-right of the public chat page (and the bottom of the admin sidebar) shows
the admin's name — collected as an extra `name` field at signup — with a **Dashboard** shortcut
and a dropdown (click the name) containing **Log out**. Signed-out visitors see an **Admin Login**
button in the same spot instead.

## API documentation

Base URL: `http://localhost:5000/api`

### Admin — Auth
| Method | Path                  | Body                          | Notes                        |
|--------|-----------------------|--------------------------------|-------------------------------|
| POST   | `/admin/auth/signup`  | `{ name, email, password }`   | Creates an admin, returns JWT |
| POST   | `/admin/auth/login`   | `{ email, password }`         | Returns JWT                   |

All routes below require `Authorization: Bearer <token>`.

### Admin — Documents
| Method | Path                              | Body / Query                        | Notes |
|--------|------------------------------------|--------------------------------------|-------|
| POST   | `/admin/documents/upload`          | multipart form, field `file` (PDF)  | Rejects non-PDF, empty files, and duplicates (by content hash) |
| GET    | `/admin/documents?search=&page=&limit=` | —                                | Paginated list, optional name search |
| DELETE | `/admin/documents/:id`             | —                                    | Removes file + Mongo record + vectors |
| POST   | `/admin/documents/:id/reprocess`   | —                                    | Re-runs extraction/embedding |

### Admin — Dashboard
| Method | Path                | Notes |
|--------|----------------------|-------|
| GET    | `/admin/dashboard`  | Total PDFs, chat sessions, questions asked, 5 most recent uploads |

### Public — Chat
| Method | Path                      | Body                                   | Notes |
|--------|----------------------------|------------------------------------------|-------|
| POST   | `/chat/ask`                | `{ sessionId?, question }`              | Server-Sent Events stream: `session`, `chunk`*, `final`, `error` events |
| GET    | `/chat/history/:sessionId` | —                                        | Full turn-by-turn history for a session |

`POST /chat/ask` response is `text/event-stream`. Example events:
```
event: session
data: {"sessionId":"..."}

event: chunk
data: {"content":"Vector "}

event: final
data: {"answer":"...","sources":[{"documentName":"handbook.pdf","pageNumber":3}],"suggestedQuestions":["..."]}
```

## Database schema (MongoDB)

**users**
| Field     | Type   | Notes            |
|-----------|--------|------------------|
| name      | String | shown in the UI after login/signup |
| email     | String | unique, lowercase |
| password  | String | bcrypt hash      |
| role      | String | `"admin"`        |

**documents**
| Field             | Type   | Notes                                   |
|-------------------|--------|-------------------------------------------|
| fileName          | String | stored filename on disk                   |
| originalName      | String | original upload filename                  |
| filePath          | String | absolute path inside the container        |
| fileHash          | String | SHA-256, used for duplicate detection      |
| fileSizeBytes     | Number |                                            |
| uploadDate        | Date   |                                            |
| processingStatus  | String | `pending`/`processing`/`completed`/`failed`/`empty` |
| processingError   | String | optional                                  |
| chunkCount        | Number | vectors stored for this document          |
| pageCount         | Number |                                            |
| uploadedBy        | ObjectId → users |                                  |

**chats**
| Field              | Type     | Notes                          |
|--------------------|----------|----------------------------------|
| sessionId          | String   | groups turns into a conversation |
| question           | String   |                                   |
| answer             | String   |                                   |
| sources            | Array    | `{ documentName, pageNumber }`   |
| suggestedQuestions | String[] |                                   |
| timestamp          | Date     |                                   |

## Edge cases handled

| Case | Where |
|------|-------|
| Large PDFs | Multer file-size limit (`MAX_FILE_SIZE_MB`); page-by-page extraction so memory stays bounded |
| Empty / scanned PDFs | `document_processor.py` marks status `empty` when no extractable text is found |
| Duplicate uploads | SHA-256 file hash checked before saving; upload rejected with a clear message |
| Unsupported file types | Multer `fileFilter` rejects anything that isn't `application/pdf` |
| LLM timeout | `AI_REQUEST_TIMEOUT_MS` on the backend rejects the pending request cleanly |
| Redis disconnects | Both Node (`reconnectStrategy`) and Python (`start_listeners` backoff loop) auto-reconnect; requests fail fast with 503 while down instead of hanging |
| Vector DB not ready | `vector_store.is_ready()` / load failures are caught and surfaced as a clean error rather than crashing the service |
| Missing API key | `GEMINI_API_KEY` absence raises a clear `RuntimeError` surfaced back through Pub/Sub as an `error` event, instead of a cryptic SDK exception |
| Concurrent users | Each `ai:request` message is dispatched onto its own `asyncio.create_task`, so slow requests never block others |
| Unnecessary / spammy queries | Rate limiting on `/chat/ask` (20 req/min/IP); empty/whitespace-only questions rejected client- and server-side |

## Evaluation criteria mapping

- **Next.js Frontend** — App Router, TypeScript, Tailwind, shadcn-style components, admin panel + public chat, streaming UI
- **Node.js Backend** — Express + TypeScript, JWT auth, Mongoose models, Multer uploads, rate limiting, centralized error handling
- **Python AI Service** — FastAPI, async Redis bridge, PDF ingestion pipeline
- **LangChain** — text splitting, Gemini embeddings/chat model, FAISS vector store
- **LangGraph** — explicit 5-node `StateGraph` matching the mandated workflow
- **Redis Pub/Sub** — the *only* channel between backend and AI service, both directions
- **Database & Vector DB design** — see schema above; FAISS index persisted to disk with a document-id → vector-id sidecar for clean per-document deletion
- **Code quality & structure** — `frontend/ backend/ python-ai/ shared/` as specified, typed end-to-end, centralized config/error handling in each service

## Notes

- The frontend and Python builds were verified locally (`tsc --noEmit`, `next build`,
  `python -m py_compile`) during development. `docker compose up --build` requires internet
  access to install packages, same as any project of this kind.
- `.env.example` files exist under `backend/`, `python-ai/`, and `frontend/`; copy each to
  `.env` and fill in real values (especially `GEMINI_API_KEY` and `JWT_SECRET`) before running.
#   P D F - K n o w l e d g e - B a s e - A I - C h a t b o t - R A G - S y s t e m  
 