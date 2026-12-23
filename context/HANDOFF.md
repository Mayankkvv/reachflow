# Handoff (2026-12-23)

**ReachFlow:** AI referral and outreach CRM for job seekers. Every email and follow-up needs explicit user approval; AI never invents facts.

**Stack in use:** React + Vite, Node + Express 5 (ESM), Mongoose, MongoDB Atlas. JavaScript only. Tailwind, React Router, Axios, Lucide, Zod, Argon2id, Jest. Groq and Gmail sending in use. Redis + BullMQ queue and scheduled sending (Step 28 verified). Planned: Telegram.

**Local folder:** C:\Users\mayank\Desktop\reachflow. **Repo:** github.com/Mayankkvv/reachflow

**Phase:** 7, Queue. **Last verified step:** 31 (sending hours and daily limit; user reported it working). **Current step:** 32 (gap between emails and the Scheduled page; issued, awaiting results). It is the last step of Phase 7.
**Next after confirmation:** Phase 8, reply detection (first re-read the Gmail API docs on read scopes and the rules in the user's files about tracked threads) (sending window, daily limit; decide D-041 and re-read Gmail's sender requirements first). Decisions: D-032 to D-060 accepted except D-047; D-047 proposed.

**Working rules**
- Mentor a beginner: one step at a time, wait for confirmation, debug before moving on.
- Step format: what, why, files, commands, code, explanation, run/test, common errors, Git commit.
- Complete files, Windows PowerShell, npm, no TypeScript, WSL or Docker.
- Check official docs for changing APIs. Never ask for secrets.

**Key decisions:** modular monolith; polling before push; see DECISIONS.md (D-003 cookie login and D-004 resumes in MongoDB accepted; D-005 to D-008 and D-017 still proposals; D-020 to D-023 accepted; D-024 to D-031 accepted, D-007 accepted; D-032 to D-054 accepted except D-041 and D-047; D-041 and D-047 proposed).
**Blockers:** none. **Risks:** KNOWN_ISSUES.md.

**Commands:** `npm run dev` in `server/` and in `client/`; `npm test` in `server/`; `npm run worker` (needs `REDIS_URL` and MongoDB) and `npm run queue:check` in `server/`.
**Inspect first:** server/src/app.js, server/src/server.js, client/src/App.jsx
