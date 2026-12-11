# Next steps

- **Phase:** 3. **Current step:** 12, CSV import API.
- **Exact next task:** user runs Step 12 and shares results.
- **Prerequisites:** Step 11 committed.
- **Files:** server/src/{middleware/{upload,rateLimit}.js,services/contactImport.service.js,controllers/contactImport.controller.js,routes/contact.routes.js,validators/contact.validator.js}, tests/contactImport.test.js
- **Expected:** preview saves nothing; import adds good rows; importing again adds 0.
- **Tests:** `npm test` (42), Postman with a test CSV against Atlas.

## Rest of Phase 3
- Step 13: CSV import screen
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
