# Next steps

- **Phase:** 3. **Current step:** 14, Do Not Contact backend.
- **Exact next task:** user adds SUPPRESSION_KEY to server/.env, runs Step 14 and shares results.
- **Prerequisites:** Step 13 committed (done).
- **Files:** server/src/{config/env.js,models/Suppression.js,services/{suppression,contact,contactImport}.service.js,validators/suppression.validator.js,controllers/{contact,suppression}.controller.js,routes/{contact,suppression}.routes.js,app.js}, tests/{setup,contact,contactImport,suppression}.test.js
- **Expected:** a contact can be marked Do Not Contact; blocked emails cannot be added or imported, even after the contact is deleted.
- **Tests:** `npm test` (54), Postman checks against Atlas.

## Rest of Phase 3
- Step 15: Do Not Contact screen (badge, mark and allow buttons, import report); finishes Phase 3

## Later phases
4. Campaigns: CRUD, resume selection, link contacts (Outreach), UI
5. AI drafts: Groq setup (verify current models), prompts, JSON validation, fact checks, review and approval UI
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
