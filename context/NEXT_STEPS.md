# Next steps

- **Phase:** 5, AI drafts. **Current step:** 21, draft model and generate endpoint.
- **Exact next task:** user runs Step 21 (tests, then Postman: write a draft for one person in a campaign) and shares results.
- **Prerequisites:** Step 20 committed (done); a saved profile; at least one campaign with a linked, active contact.
- **Files:** server/{src/models/Draft.js,src/validators/aiDraft.validator.js,src/services/{draftPrompt,draft,groq,campaign,contact}.service.js,src/controllers/draft.controller.js,src/routes/campaign.routes.js,src/middleware/rateLimit.js,tests/{setup,draftPrompt,draft}.test.js}
- **Expected:** `npm test` 12 suites, 128 tests; `POST /api/campaigns/:id/outreach/:outreachId/drafts` returns 201 with subject, body, `ai.factsUsed`, `ai.missingInfo`, `ai.unsupportedClaims`, `ai.warnings`; the outreach stage becomes `drafted`; `GET` on the same URL lists the versions.

## Rest of Phase 5
22. Draft review screen (client): read a draft, see facts used and warnings, edit (new `user` version), status Drafted, Under Review, Approved; editing invalidates approval; audit trail
Nothing is sent in Phase 5.

## Later phases
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
