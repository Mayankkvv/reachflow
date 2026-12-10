# Next steps

- **Phase:** 1. **Current step:** 3, connect React to the API.
- **Exact next task:** user runs Step 3 and shares results.
- **Prerequisites:** Steps 1–2 working; Node 22.22+.
- **Files:** client/vite.config.js, client/index.html, client/src/{main.jsx,App.jsx,index.css,api/,components/,pages/}
- **Expected:** http://localhost:5173/status shows "All systems working".
- **Tests:** status page with backend on and off, unknown URL, `npm run lint`, `npm run build`.

## Rest of Phase 1
Nothing after Step 3.

## Later phases
2. Auth and profile: register, login, auth middleware, auth UI, profile API and UI, resume upload
3. Contacts: model + CRUD, search/pagination, UI, CSV import with validation and dedupe, suppression list
4. Campaigns: CRUD, resume selection, link contacts (Outreach), UI
5. AI drafts: Groq setup (verify current models), prompts, JSON validation, fact checks, review and approval UI
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
