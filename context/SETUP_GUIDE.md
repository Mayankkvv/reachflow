# Setup guide (Windows PowerShell)

## Required
Node.js 22.12+ (current LTS recommended) with npm, Git, VS Code.

## Install
```powershell
git clone https://github.com/Mayankkvv/reachflow.git
cd reachflow
cd server
npm install
Copy-Item .env.example .env
cd ..\client
npm install
```

## Run (two terminals)
```powershell
cd server; npm run dev    # http://localhost:5000
cd client; npm run dev    # http://localhost:5173
```

## Environment variables
Names live in `server/.env.example`. Real values only in `server/.env` (never committed).
Current: NODE_ENV, PORT.

## Services not configured yet
MongoDB (Step 2), Groq (Phase 5), Google OAuth (Phase 6), Redis and worker (Phase 7), Telegram (Phase 10).
