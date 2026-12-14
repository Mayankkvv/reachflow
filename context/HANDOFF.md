# Handoff (2026-12-13)

**ReachFlow:** AI referral and outreach CRM for job seekers. Every email and follow-up needs explicit user approval; AI never invents facts.

**Stack in use:** React + Vite, Node + Express 5 (ESM), Mongoose, MongoDB Atlas. JavaScript only. Tailwind, React Router, Axios, Lucide, Zod, Argon2id, Jest. Planned: Groq, Redis + BullMQ, Gmail API, Telegram.

**Local folder:** C:\Users\mayank\Desktop\reachflow. **Repo:** github.com/Mayankkvv/reachflow

**Phase:** 5, AI drafts. **Last verified step:** 21 (AI drafts). **Current step:** 22 (review and approval API, issued, awaiting results).
**Next after confirmation:** Step 23, draft review screen (client). Groq model facts: D-024. How drafts are made safe and approved: D-007, D-027 to D-030.

**Working rules**
- Mentor a beginner: one step at a time, wait for confirmation, debug before moving on.
- Step format: what, why, files, commands, code, explanation, run/test, common errors, Git commit.
- Complete files, Windows PowerShell, npm, no TypeScript, WSL or Docker.
- Check official docs for changing APIs. Never ask for secrets.

**Key decisions:** modular monolith; polling before push; see DECISIONS.md (D-003 cookie login and D-004 resumes in MongoDB accepted; D-005 to D-008 and D-017 still proposals; D-020 to D-023 accepted; D-024 to D-028 accepted, D-029 and D-030 proposed; D-007 is implemented in Step 22 and accepted once verified).
**Blockers:** none. **Risks:** KNOWN_ISSUES.md.

**Commands:** `npm run dev` in `server/` and in `client/`; `npm test` in `server/`.
**Inspect first:** server/src/app.js, server/src/server.js, client/src/App.jsx
