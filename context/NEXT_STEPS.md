# Next steps

- **Phase:** 1. **Current step:** 1, project initialization.
- **Exact next task:** user runs Step 1 and shares results.
- **Prerequisites:** Node 22.12+ (current LTS recommended), Git, VS Code, GitHub account.
- **Files:** .gitignore, README.md, client/, server/{package.json,.env,.env.example,src/app.js,src/server.js}, context/
- **Expected:** API JSON on http://localhost:5000, React starter on http://localhost:5173, pushed to GitHub without .env.
- **Tests:** both URLs, a 404 route, `git check-ignore -v server/.env`.

## Rest of Phase 1
- Step 2: MongoDB Atlas, env validation, GET /api/health
- Step 3: Tailwind, React Router, Axios, Vite proxy, health shown in UI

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
