# Handoff (2026-12-10)

**ReachFlow:** AI referral and outreach CRM for job seekers. Every email and follow-up needs explicit user approval; AI never invents facts.

**Stack in use:** React + Vite, Node + Express 5 (ESM), Mongoose, MongoDB Atlas. JavaScript only. Step 3 adds Tailwind, React Router, Axios, Lucide. Planned: Groq, Redis + BullMQ, Gmail API, Telegram.

**Local folder:** C:\Users\mayank\Desktop\reachflow. **Repo:** github.com/Mayankkvv/reachflow

**Phase:** 1. **Last verified step:** 2 (MongoDB + GET /api/health). **Current step:** 3 (issued, awaiting results).
**Next after confirmation:** Phase 2, Step 4: User model and registration (password hashing, validation, first tests).

**Working rules**
- Mentor a beginner: one step at a time, wait for confirmation, debug before moving on.
- Step format: what, why, files, commands, code, explanation, run/test, common errors, Git commit.
- Complete files, Windows PowerShell, npm, no TypeScript, WSL or Docker.
- Check official docs for changing APIs. Never ask for secrets.

**Key decisions:** modular monolith; polling before push; see DECISIONS.md (D-003 to D-010 are proposals not yet confirmed; D-003 is needed for Phase 2).
**Blockers:** none. **Risks:** KNOWN_ISSUES.md.

**Commands:** `npm run dev` in `server/` and in `client/`.
**Inspect first:** server/src/app.js, server/src/server.js, client/src/App.jsx
