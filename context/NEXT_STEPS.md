# Next steps

- **Phase:** 2. **Current step:** 8, master profile UI.
- **Exact next task:** user runs Step 8 and shares results.
- **Prerequisites:** Step 7 committed.
- **Files:** client/src/{api/profile.js,lib/profileForm.js,components/{FormField,FormSection,ListSection,Layout}.jsx,pages/ProfilePage.jsx,App.jsx}
- **Expected:** profile can be edited, saved and is still there after reload.
- **Tests:** browser checks, `npm run lint`, `npm run build`.

## Rest of Phase 2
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
