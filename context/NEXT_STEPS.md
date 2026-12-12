# Next steps

- **Phase:** 4, Campaigns. **Current step:** 18, campaigns screen.
- **Exact next task:** user runs Step 18 and shares results.
- **Prerequisites:** Step 17 committed (done).
- **Files:** client/src/{api/campaigns.js,lib/campaignOptions.js,components/{CampaignForm,Layout}.jsx,pages/CampaignsPage.jsx,App.jsx}
- **Expected:** a Campaigns page with a status filter and pages; a form to create and edit a campaign (job details, resume picker, status); delete with a warning. Saving is disabled until the resume list has loaded, so an edit can never wipe the chosen resume by accident.
- **Tests:** browser checks, `npm run lint`, `npm run build`.

## Phase 4 plan
- Step 16: Campaign model and API (verified)
- Step 17: Outreach model; link contacts to a campaign (verified)
- Step 18: Campaigns screen (this step)
- Step 19: Campaign page: linked contacts, contact picker (shows skipped contacts and reasons), remove a contact from the campaign. Phase 4 ends here

## Later phases
5. AI drafts: Groq setup (verify current models), prompts, JSON validation, fact checks, review and approval UI
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
