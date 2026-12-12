# Next steps

- **Phase:** 3. **Current step:** 15, Do Not Contact screen (last step of Phase 3).
- **Exact next task:** user runs Step 15 and shares results.
- **Prerequisites:** Step 14 committed (done).
- **Files:** client/src/{api/contacts.js,pages/ContactsPage.jsx,pages/ImportContactsPage.jsx}
- **Expected:** a Do Not Contact badge, mark and allow buttons, a delete warning for blocked contacts, and blocked rows in the import report.
- **Tests:** browser checks, `npm run lint`, `npm run build`.

## Next phase
- Phase 4, Campaigns: Campaign model and API, choose a resume, link contacts (Outreach records), campaign screens. Blocked and archived contacts must not be linkable.

## Later phases
4. Campaigns: CRUD, resume selection, link contacts (Outreach), UI (next after Step 15)
5. AI drafts: Groq setup (verify current models), prompts, JSON validation, fact checks, review and approval UI
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
