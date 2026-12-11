# Next steps

- **Phase:** 3. **Current step:** 13, CSV import screen.
- **Exact next task:** user runs Step 13 and shares results.
- **Prerequisites:** Step 12 committed.
- **Files:** client/src/{api/contacts.js,components/ContactsTabs.jsx,pages/ImportContactsPage.jsx,App.jsx}
- **Expected:** preview a CSV, import the good rows, see them under Contacts.
- **Tests:** browser checks, `npm run lint`, `npm run build`.

## Rest of Phase 3
- Step 14: Do Not Contact (suppression) list

## Later phases
4. Campaigns: CRUD, resume selection, link contacts (Outreach), UI
5. AI drafts: Groq setup (verify current models), prompts, JSON validation, fact checks, review and approval UI
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
