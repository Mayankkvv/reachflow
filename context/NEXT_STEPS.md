# Next steps

- **Phase:** 5, AI drafts. **Current step:** 23, draft review screen (client, plus one small server change).
- **Exact next task:** user runs Step 23 (server tests, then the browser: open a person from the campaign page, write a draft, edit, start review, approve, withdraw) and shares results.
- **Prerequisites:** Step 22 committed (done); the profile saved; an active campaign with at least one person; `GROQ_API_KEY` set in `server/.env`.
- **Files:** server/{src/services/draft.service.js,src/controllers/draft.controller.js,tests/draftPerson.test.js}; client/src/{api/drafts.js,lib/draftOptions.js,components/{DraftView,DraftEditor,ApprovePanel,DraftVersions,CampaignPeople}.jsx,pages/DraftPage.jsx,App.jsx}
- **Expected:** `npm test` 14 suites, 155 tests; route `/campaigns/:id/people/:outreachId`; nothing is sent from the page.

## Rest of Phase 5
After Step 23 Phase 5 is complete. Nothing is sent in Phase 5.

## Later phases
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history. Before every send: newest version only, status `approved`, outreach stage `approved`, approval fingerprint recomputed and equal, contact active and not on Do Not Contact
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
