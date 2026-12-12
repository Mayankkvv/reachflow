# Next steps

- **Phase:** 4, Campaigns. **Current step:** 19, campaign page with the contact picker (last step of Phase 4).
- **Exact next task:** user runs Step 19 and shares results.
- **Prerequisites:** Step 18 committed (done).
- **Files:** client/src/{api/{campaigns,outreach}.js,lib/campaignOptions.js,components/{ContactPicker,CampaignPeople}.jsx,pages/{CampaignPage,CampaignsPage}.jsx,App.jsx}
- **Expected:** `/campaigns/:id` shows the campaign and its people; "Add people" opens a picker (active contacts only, Do Not Contact people disabled, search, pages, selection kept across pages, up to 100 at a time); the result says how many were added, how many were already in, and who was skipped and why; people can be removed while their stage is New; a completed campaign cannot take new people.
- **Tests:** browser checks, `npm run lint`, `npm run build`.

## Phase 5 (after Phase 4 is confirmed): AI drafts
Before any code: check the current Groq documentation and verify the model identifiers and structured-output support (the spec requires this). Then: Groq client and key handling (key only in `server/.env`, never in the browser), a draft model, prompts that treat notes and the job description as untrusted data, JSON validation of the answer (personalization reason, verified facts used, missing information, unsupported claims), a fact check against the user's real data, and the review and approval screen (Drafted, Under Review, Approved; editing invalidates approval; audit trail of generated and edited versions). Nothing is sent in Phase 5.

## Later phases
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
