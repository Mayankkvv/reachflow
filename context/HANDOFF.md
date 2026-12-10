# Handoff (2026-12-10)

**ReachFlow:** AI referral and outreach CRM for job seekers. Every email and follow-up needs explicit user approval; AI never invents facts.

**Stack:** React + Vite, Node + Express 5 (ESM), JavaScript only. Planned: Tailwind, MongoDB Atlas, Groq, Redis + BullMQ, Gmail API, Telegram.

**Phase:** 1. **Last completed step:** none verified. **Current step:** 1 (issued, awaiting user's results).
**Next after confirmation:** record Step 1 in PROGRESS_LOG, then Step 2 (MongoDB Atlas + /api/health).

**Working rules**
- Mentor a beginner: one step at a time, wait for confirmation, debug before moving on.
- Step format: what, why, files, commands, code, explanation, run/test, common errors, Git commit.
- Complete files, Windows PowerShell, npm, no TypeScript, WSL or Docker.
- Check official docs for changing APIs. Never ask for secrets.

**Key decisions:** modular monolith; polling before push; see DECISIONS.md (D-003 to D-010 are proposals not yet confirmed).
**Blockers:** none. **Risks:** KNOWN_ISSUES.md.

**Commands:** `npm run dev` in `server/` and in `client/`.
**Inspect first:** server/src/app.js, server/src/server.js, client/src/App.jsx
