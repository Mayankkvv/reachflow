# Next steps

- **Phase:** 2. **Current step:** 6, register and login screens.
- **Exact next task:** user runs Step 6 and shares results.
- **Prerequisites:** Step 5 committed; server and client run.
- **Files:** client/src/{main.jsx,App.jsx,api/,context/,hooks/,components/,pages/}
- **Expected:** sign up, stay logged in after reload, log out; /dashboard needs login.
- **Tests:** browser checks, `npm run lint`, `npm run build`.

## Rest of Phase 2
- Step 7: master profile API
- Step 8: master profile UI
- Step 9: resume upload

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
