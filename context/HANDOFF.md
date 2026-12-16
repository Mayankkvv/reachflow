# Handoff (2026-12-16)

**ReachFlow:** AI referral and outreach CRM for job seekers. Every email and follow-up needs explicit user approval; AI never invents facts.

**Stack in use:** React + Vite, Node + Express 5 (ESM), Mongoose, MongoDB Atlas. JavaScript only. Tailwind, React Router, Axios, Lucide, Zod, Argon2id, Jest. Groq and Gmail sending in use. Redis + BullMQ queue foundation issued (Step 27). Planned: Telegram.

**Local folder:** C:\Users\mayank\Desktop\reachflow. **Repo:** github.com/Mayankkvv/reachflow

**Phase:** 7, Queue. **Last verified step:** 26 (resolve unknown sends; user reported done, 300 tests passing). **Current step:** 27 (queue foundation: Redis, BullMQ, ping worker; issued, awaiting results; sends nothing).
**Next after confirmation:** decide D-041 (opt-out sentence) and Gmail sender requirements, then the send job. Decisions: D-032 to D-045 accepted except D-041; D-041 and D-046 to D-049 proposed (D-047, production Redis, is open).

**Working rules**
- Mentor a beginner: one step at a time, wait for confirmation, debug before moving on.
- Step format: what, why, files, commands, code, explanation, run/test, common errors, Git commit.
- Complete files, Windows PowerShell, npm, no TypeScript, WSL or Docker.
- Check official docs for changing APIs. Never ask for secrets.

**Key decisions:** modular monolith; polling before push; see DECISIONS.md (D-003 cookie login and D-004 resumes in MongoDB accepted; D-005 to D-008 and D-017 still proposals; D-020 to D-023 accepted; D-024 to D-031 accepted, D-007 accepted; D-032 to D-045 accepted except D-041; D-046 to D-049 proposed).
**Blockers:** none. **Risks:** KNOWN_ISSUES.md.

**Commands:** `npm run dev` in `server/` and in `client/`; `npm test` in `server/`; `npm run worker` and `npm run queue:check` in `server/` (need `REDIS_URL`).
**Inspect first:** server/src/app.js, server/src/server.js, client/src/App.jsx
