# Next steps

- **Phase:** 3. **Current step:** 11, contacts screen.
- **Exact next task:** user runs Step 11 and shares results.
- **Prerequisites:** Step 10 committed.
- **Files:** client/src/{api/contacts.js,lib/contactOptions.js,components/{ContactForm,Layout}.jsx,pages/ContactsPage.jsx,App.jsx}
- **Expected:** contacts can be added, searched, filtered, edited, archived and deleted in the browser.
- **Tests:** browser checks, `npm run lint`, `npm run build`.

## Rest of Phase 3
- Step 12: CSV import with validation and duplicate handling
- Step 13: Do Not Contact (suppression) list

## Later phases
4. Campaigns: CRUD, resume selection, link contacts (Outreach), UI
5. AI drafts: Groq setup (verify current models), prompts, JSON validation, fact checks, review and approval UI
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
