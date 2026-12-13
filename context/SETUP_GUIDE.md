# Setup guide (Windows PowerShell)

## Required
Node.js 22.22+ (current LTS recommended) with npm, Git, VS Code.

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

## Tests
```powershell
cd server; npm test
```
npm may report blocked install scripts for argon2 and @parcel/watcher; both work without them.

## Environment variables
Names live in `server/.env.example`. Real values only in `server/.env` (never committed).
Current: NODE_ENV, PORT, MONGODB_URI, JWT_SECRET, SUPPRESSION_KEY (from Step 14; must differ from JWT_SECRET).
Generate JWT_SECRET and SUPPRESSION_KEY (run twice, one value each): `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
Planned from Step 20 (optional, the app runs without them): GROQ_API_KEY (key from console.groq.com/keys, only in `server/.env`), GROQ_MODEL (default `openai/gpt-oss-120b`). Check the AI connection with `npm run ai:check` in `server/`.
SUPPRESSION_KEY must be kept safe and never changed: it is what recognises everyone on the Do Not Contact list. Back it up somewhere private (not in the repo).

## MongoDB Atlas
1. Free cluster. 2. Database user with `readWrite` on `reachflow` only. 3. Add your current IP under Network Access.
4. Connect -> Drivers, copy the string, add `/reachflow` before `?`, put it in `server/.env`.
If you see `querySrv ECONNREFUSED`, use the non-SRV `mongodb://` string.

## Services not configured yet
Groq (Phase 5), Google OAuth (Phase 6), Redis and worker (Phase 7), Telegram (Phase 10).

## Troubleshooting
- "Could not connect to any servers in your MongoDB Atlas cluster": your IP may have changed (add it under Network Access), or the network blocks the database port (try another network).
