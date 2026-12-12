# Next steps

- **Phase:** 4, Campaigns. **Current step:** 16, campaign model and API.
- **Exact next task:** user runs Step 16 and shares results.
- **Prerequisites:** Step 15 committed (done).
- **Files:** server/src/{models/Campaign.js,validators/campaign.validator.js,services/campaign.service.js,controllers/campaign.controller.js,routes/campaign.routes.js,app.js,services/resume.service.js}, tests/{campaign,resume}.test.js
- **Expected:** `/api/campaigns` create, list, read, replace, delete; a campaign may use only the user's own resume; a resume used by a campaign cannot be deleted (409).
- **Tests:** `npm test` in `server/`, then Postman checks.

## Phase 4 plan
- Step 16: Campaign model and API (this step)
- Step 17: Outreach model; link contacts to a campaign (one Outreach per contact and campaign). Blocked (Do Not Contact) and archived contacts must not be linkable; deleting a contact or campaign also deletes its Outreach records
- Step 18: Campaign screens (list, form, contact picker)

## Later phases
5. AI drafts: Groq setup (verify current models), prompts, JSON validation, fact checks, review and approval UI
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
