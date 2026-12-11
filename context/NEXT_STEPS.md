# Next steps

- **Phase:** 3. **Current step:** 10, contacts API.
- **Exact next task:** user runs Step 10 and shares results.
- **Prerequisites:** Steps 8 and 9 committed.
- **Files:** server/src/{models/Contact.js,validators/{common.js,contact.validator.js,profile.validator.js},middleware/validate.js,services/contact.service.js,controllers/contact.controller.js,routes/contact.routes.js,app.js}, server/tests/contact.test.js
- **Expected:** contacts can be added, listed, searched, edited and deleted; same email twice gives 409.
- **Tests:** `npm test` (35), Postman checks against Atlas.

## Rest of Phase 3
- Step 11: contacts screen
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
