# 🌌 Aether — AI Companion Chatbot

Aether is an empathetic AI companion that remembers your emotions, responds with contextual awareness, and supports voice interaction. Built with React, Node.js, MySQL, and LLaMA 3 via Ollama.

---

## ✨ Features

- 🤖 **AI Chat** powered by LLaMA 3 (via Ollama)
- 🔐 **Auth** — Username/password login + **Google OAuth**
- 🧠 **Emotional Memory** — Tracks mood across sessions with sentiment analysis
- 🗣️ **Voice I/O** — Speak to Aether and hear responses (multi-language)
- 📊 **Mood Dashboard** — Visualize emotional trends over time
- 📄 **PDF Export** — Save individual chats or full history as PDFs
- 💙 **Proactive Check-ins** — Hourly cron job for emotional support

---

## 🗂️ Project Structure

```
Aether/
├── backend/          # Node.js + Express API
│   ├── server.js
│   ├── .env.example  # Copy to .env and fill in values
│   └── package.json
├── chatbot/          # React + Vite frontend
│   ├── src/
│   │   ├── components/
│   │   └── App.jsx
│   ├── .env.example
│   └── package.json
└── my sql/           # Database schema & migrations
```

---

## ⚙️ Setup

### 1. Clone the repo
```bash
git clone https://github.com/YOUR_USERNAME/Aether.git
cd Aether
```

### 2. Backend
```bash
cd backend
cp .env.example .env      # Fill in your credentials
npm install
npm start
```

### 3. Frontend
```bash
cd chatbot
cp .env.example .env      # Fill in your Google Client ID
npm install
npm run dev
```

### 4. MySQL
Run the SQL files in `my sql/` to create the database and tables.

---

## 🔑 Environment Variables

### `backend/.env`
| Key | Description |
|-----|-------------|
| `PORT` | Server port (default: 5000) |
| `DB_HOST` | MySQL host |
| `DB_USER` | MySQL username |
| `DB_PASSWORD` | MySQL password |
| `DB_NAME` | Database name |
| `JWT_SECRET` | Secret key for JWT tokens |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID |

### `chatbot/.env`
| Key | Description |
|-----|-------------|
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth Client ID (same as backend) |

---

## 🤖 AI Setup (Ollama + LLaMA 3)

1. Install [Ollama](https://ollama.com)
2. Pull the model: `ollama pull llama3`
3. Ollama runs at `http://localhost:11434` by default

---

## 🚀 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, React Router |
| Backend | Node.js, Express 5 |
| Database | MySQL 2 |
| AI | LLaMA 3 via Ollama |
| Auth | JWT + Google OAuth 2.0 |
| PDF | PDFKit |
| Sentiment | Sentiment.js |

---

## 📝 License

MIT
