# 📚 PDF Knowledge Base AI Chatbot (RAG System)

> AI-powered Knowledge Base Chatbot built with **Next.js**, **Node.js**, **FastAPI**, **LangChain**, **LangGraph**, **Redis Pub/Sub**, **FAISS**, and **Google Gemini**.

An administrator uploads PDF documents that become the chatbot's knowledge base. Users can ask questions through a public chatbot interface and receive AI-generated answers grounded in those documents with **source citations**, **live streaming responses**, and **AI-generated follow-up questions**.

---

## 🚀 Features

### 👨‍💼 Admin Dashboard

- Secure JWT Authentication
- Upload PDF documents
- Duplicate PDF detection (SHA-256)
- Delete documents
- Reprocess documents
- Dashboard analytics
- Search & Pagination

### 🤖 AI Chatbot

- Retrieval-Augmented Generation (RAG)
- Live streaming responses (SSE)
- Source citations
- Suggested follow-up questions
- Conversation history
- Session management
- General knowledge fallback

### ⚡ Backend Features

- Redis Pub/Sub communication
- Async processing
- LangGraph workflow
- LangChain RAG pipeline
- FAISS vector search
- Gemini LLM
- Docker support
- Rate limiting
- Error handling
- Automatic Redis reconnect

---

# 🏗 Tech Stack

| Layer | Technology |
|--------|------------|
| Frontend | Next.js 15, TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Node.js, Express.js, TypeScript |
| AI Service | Python, FastAPI, LangChain, LangGraph |
| LLM | Google Gemini |
| Embeddings | Gemini Embeddings |
| Database | MongoDB |
| Vector Store | FAISS |
| Messaging | Redis Pub/Sub |
| Authentication | JWT |
| Deployment | Docker & Docker Compose |

---

# 📂 Project Structure

```text
PDF-Knowledge-Base-Chatbot/
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   └── ...
│
├── backend/
│   ├── src/
│   ├── routes/
│   ├── controllers/
│   ├── middleware/
│   ├── services/
│   └── ...
│
├── python-ai/
│   ├── app/
│   │   ├── graph/
│   │   ├── services/
│   │   ├── vector_store/
│   │   └── ...
│   └── requirements.txt
│
├── shared/
│
├── docker-compose.yml
│
└── README.md
```

---

# 🏛 Architecture

```
                        HTTP/SSE

        +------------------------------+
        |          Frontend            |
        |      Next.js + Tailwind      |
        +--------------+---------------+
                       |
                       |
                       ▼
        +------------------------------+
        |    Express Backend (Node)    |
        +--------------+---------------+
                       |
             Redis Pub/Sub Channels
                       |
      +----------------+----------------+
      |                                 |
      ▼                                 ▼
 ai:request                    ai:document
      |                                 |
      +----------------+----------------+
                       |
                       ▼
       +-------------------------------+
       |     FastAPI AI Service         |
       | LangChain + LangGraph + Gemini |
       +---------------+----------------+
                       |
          +------------+------------+
          |                         |
          ▼                         ▼
      MongoDB                  FAISS Index
```

---

# 🔄 LangGraph Workflow

```text
Receive Question
        │
        ▼
Retrieve Context
        │
        ▼
Generate Answer
        │
        ▼
Generate Suggested Questions
        │
        ▼
Return Final Response
```

---

# 📡 Redis Pub/Sub

| Channel | Publisher | Subscriber | Purpose |
|----------|-----------|------------|---------|
| ai:request | Backend | Python AI | User Question |
| ai:response | Python AI | Backend | Stream Tokens |
| ai:document | Backend | Python AI | Document Processing |
| ai:document:status | Python AI | Backend | Processing Status |

---

# 🚀 Quick Start

## 1. Clone Repository

```bash
git clone https://github.com/yourusername/PDF-Knowledge-Base-Chatbot.git

cd PDF-Knowledge-Base-Chatbot
```

---

## 2. Configure Environment Variables

```bash
cp backend/.env.example backend/.env

cp frontend/.env.example frontend/.env

cp python-ai/.env.example python-ai/.env
```

Update:

```
GEMINI_API_KEY=

JWT_SECRET=

MONGODB_URI=

REDIS_URL=
```

---

## 3. Docker Setup

```bash
docker compose up --build
```

---

# 💻 Local Development

## Backend

```bash
cd backend

npm install

npm run dev
```

---

## AI Service

```bash
cd python-ai

python -m venv .venv

.venv\Scripts\activate

pip install -r requirements.txt

uvicorn app.main:app --reload
```

---

## Frontend

```bash
cd frontend

npm install

npm run dev
```

---

# 🌐 URLs

| Service | URL |
|----------|-----|
| Frontend | http://localhost:3000 |
| Chat | http://localhost:3000/chat |
| Admin | http://localhost:3000/admin/signup |
| Backend | http://localhost:5000 |
| AI Service | http://localhost:8000 |

---

# 📄 API Endpoints

## Authentication

```
POST /api/admin/auth/signup

POST /api/admin/auth/login
```

## Documents

```
POST /api/admin/documents/upload

GET /api/admin/documents

DELETE /api/admin/documents/:id

POST /api/admin/documents/:id/reprocess
```

## Dashboard

```
GET /api/admin/dashboard
```

## Chat

```
POST /api/chat/ask

GET /api/chat/history/:sessionId
```

---

# 💾 Database Schema

### Users

- Name
- Email
- Password
- Role

### Documents

- Original Name
- File Hash
- Upload Date
- Chunk Count
- Page Count
- Processing Status

### Chats

- Session ID
- Question
- Answer
- Sources
- Suggested Questions
- Timestamp

---

# ✨ Key Highlights

- 🔐 JWT Authentication
- 📄 PDF Upload
- 🔍 Semantic Search
- 🤖 LangChain RAG
- 🧠 LangGraph Workflow
- ⚡ Gemini LLM
- 📚 FAISS Vector Store
- 🔄 Redis Pub/Sub
- 💬 Live Token Streaming
- 📖 Source Citations
- 💡 Suggested Questions
- 🕒 Chat History
- 🚀 Docker Deployment

---

# 🛡 Edge Cases

- Large PDFs
- Empty PDFs
- Duplicate Uploads
- Invalid Files
- AI Timeout
- Redis Failure
- Missing API Keys
- Concurrent Users
- Rate Limiting

---

# 📈 Future Improvements

- OCR for scanned PDFs
- Hybrid Search (BM25 + Vector)
- OpenAI Support
- Azure OpenAI Support
- Multi-language Chat
- Semantic Cache
- Kubernetes Deployment

---

# 📸 Screenshots

Add screenshots here.

```
📁 screenshots/
│
├── dashboard.png
├── upload.png
├── chatbot.png
├── chat-history.png
└── streaming.png
```

---

# 🤝 Contributing

```bash
Fork the repository

Create your feature branch

git checkout -b feature-name

Commit your changes

git commit -m "Added new feature"

Push to GitHub

git push origin feature-name

Create Pull Request
```

---

# ⭐ Support

If you found this project useful, please consider giving it a ⭐ on GitHub.

---

# 👨‍💻 Author

**Diptesh Kumar**

**GenAI & Full Stack Developer**

- 💼 LinkedIn: *Add your LinkedIn*
- 💻 GitHub: *Add your GitHub*

---

## 📜 License

This project is licensed under the **MIT License**.
