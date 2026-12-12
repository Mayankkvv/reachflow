# Next steps

- **Phase:** 4, Campaigns. **Current step:** 17, Outreach records and linking contacts to a campaign.
- **Exact next task:** user runs Step 17 and shares results.
- **Prerequisites:** Step 16 committed (done).
- **Files:** server/src/{models/{Outreach,Campaign}.js,validators/{outreach,campaign}.validator.js,services/{outreach,campaign,contact}.service.js,controllers/outreach.controller.js,routes/campaign.routes.js}, tests/{outreach,campaign,suppression}.test.js
- **Expected:** `POST/GET /api/campaigns/:id/outreach` and `DELETE /api/campaigns/:id/outreach/:outreachId`; archived, Do Not Contact and unknown contacts are skipped and reported; deleting a contact or a campaign deletes its outreach records; campaigns get a `jobId` field (it is in the spec and was missed in Step 16).
- **Tests:** `npm test` in `server/` (expect 9 suites, 79 tests), then Postman checks.

## Phase 4 plan
- Step 16: Campaign model and API (verified)
- Step 17: Outreach model; link contacts to a campaign (this step)
- Step 18: Campaign screens (list, form with resume picker, contact picker, linked contacts)

## Later phases
5. AI drafts: Groq setup (verify current models), prompts, JSON validation, fact checks, review and approval UI
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
