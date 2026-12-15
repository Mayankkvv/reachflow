# Handoff (2026-12-15)

**ReachFlow:** AI referral and outreach CRM for job seekers. Every email and follow-up needs explicit user approval; AI never invents facts.

**Stack in use:** React + Vite, Node + Express 5 (ESM), Mongoose, MongoDB Atlas. JavaScript only. Tailwind, React Router, Axios, Lucide, Zod, Argon2id, Jest. Groq in use. Planned: Redis + BullMQ, Gmail sending, Telegram.

**Local folder:** C:\Users\mayank\Desktop\reachflow. **Repo:** github.com/Mayankkvv/reachflow

**Phase:** 6, Gmail. **Last verified step:** 24 (connect Gmail; user reported done and pushed). **Current step:** 25 (send ONE approved email by hand, issued, awaiting results).
**Next after confirmation:** Step 26, resolve unknown or stale sends. Decisions: D-032 to D-035 accepted; D-036 to D-041 (sending) proposed.

**Working rules**
- Mentor a beginner: one step at a time, wait for confirmation, debug before moving on.
- Step format: what, why, files, commands, code, explanation, run/test, common errors, Git commit.
- Complete files, Windows PowerShell, npm, no TypeScript, WSL or Docker.
- Check official docs for changing APIs. Never ask for secrets.

**Key decisions:** modular monolith; polling before push; see DECISIONS.md (D-003 cookie login and D-004 resumes in MongoDB accepted; D-005 to D-008 and D-017 still proposals; D-020 to D-023 accepted; D-024 to D-031 accepted, D-007 accepted; D-032 to D-035 accepted; D-036 to D-041 proposed).
**Blockers:** none. **Risks:** KNOWN_ISSUES.md.

**Commands:** `npm run dev` in `server/` and in `client/`; `npm test` in `server/`.
**Inspect first:** server/src/app.js, server/src/server.js, client/src/App.jsx
