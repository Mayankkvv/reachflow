# Handoff (2026-12-11)

**ReachFlow:** AI referral and outreach CRM for job seekers. Every email and follow-up needs explicit user approval; AI never invents facts.

**Stack in use:** React + Vite, Node + Express 5 (ESM), Mongoose, MongoDB Atlas. JavaScript only. Tailwind, React Router, Axios, Lucide, Zod, Argon2id, Jest. Planned: Groq, Redis + BullMQ, Gmail API, Telegram.

**Local folder:** C:\Users\mayank\Desktop\reachflow. **Repo:** github.com/Mayankkvv/reachflow

**Phase:** 2. **Last verified step:** 5 (login sessions). Step 3 UI: confirmation pending. **Current step:** 6 (auth screens, issued).
**Next after confirmation:** Step 7, master profile API.

**Working rules**
- Mentor a beginner: one step at a time, wait for confirmation, debug before moving on.
- Step format: what, why, files, commands, code, explanation, run/test, common errors, Git commit.
- Complete files, Windows PowerShell, npm, no TypeScript, WSL or Docker.
- Check official docs for changing APIs. Never ask for secrets.

**Key decisions:** modular monolith; polling before push; see DECISIONS.md (D-003 cookie login accepted; D-004 to D-010 still proposals).
**Blockers:** none. **Risks:** KNOWN_ISSUES.md.

**Commands:** `npm run dev` in `server/` and in `client/`; `npm test` in `server/`.
**Inspect first:** server/src/app.js, server/src/server.js, client/src/App.jsx
