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

Step 25 added one server dependency, `nodemailer` (it only builds the email text; it is in `package.json`, so `npm install` brings it).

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
From Step 20 (optional, the app runs without them): GROQ_API_KEY (key from console.groq.com/keys, only in `server/.env`), GROQ_MODEL (default `openai/gpt-oss-120b`). Check the AI connection with `npm run ai:check` in `server/`.
From Step 24 (optional, the app runs without them; the first three go together): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI (`http://localhost:5173/api/gmail/callback`), and TOKEN_ENCRYPTION_KEY (required once Google is set; must differ from JWT_SECRET). Generate the key (one line, output only into `server/.env`): `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Back it up privately: losing it means reconnecting Gmail.
SUPPRESSION_KEY must be kept safe and never changed: it is what recognises everyone on the Do Not Contact list. Back it up somewhere private (not in the repo).

## MongoDB Atlas
1. Free cluster. 2. Database user with `readWrite` on `reachflow` only. 3. Add your current IP under Network Access.
4. Connect -> Drivers, copy the string, add `/reachflow` before `?`, put it in `server/.env`.
If you see `querySrv ECONNREFUSED`, use the non-SRV `mongodb://` string.

## Google Cloud (Step 24)
1. console.cloud.google.com: create a project (for example `reachflow`). 2. Enable the Gmail API. 3. Google Auth Platform (menus may be named slightly differently): Audience = External, publishing status Testing, add your own Gmail address as a test user; fill in the app name and your email under Branding. 4. Data Access: add the `gmail.send` scope. 5. Clients: create an OAuth client of type Web application with the authorised redirect URI `http://localhost:5173/api/gmail/callback` (exact, no trailing slash). 6. Copy the Client ID and Client secret into `server/.env` only. Never paste them into chat, code or Git.
In Testing status the refresh token expires after 7 days (KI-028): use Reconnect on the Gmail page.

## Services not configured yet
Redis and worker (Phase 7), Telegram (Phase 10). Groq (Step 20) and Google OAuth (Step 24) are optional settings.

## Troubleshooting
- "Could not connect to any servers in your MongoDB Atlas cluster": your IP may have changed (add it under Network Access), or the network blocks the database port (try another network).
