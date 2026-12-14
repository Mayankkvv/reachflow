# Next steps

- **Phase:** 5, AI drafts. **Current step:** 22, draft review and approval API (server only).
- **Exact next task:** user runs Step 22 (tests, then Postman: edit a draft, review it, approve it, edit again to see the approval cancelled) and shares results.
- **Prerequisites:** Step 21 committed (done); a draft written for one person.
- **Files:** server/{src/models/Draft.js,src/validators/{aiDraft,draft}.validator.js,src/utils/approvalHash.js,src/services/{draft,draftReview}.service.js,src/controllers/draft.controller.js,src/routes/campaign.routes.js,tests/draftReview.test.js}
- **Expected:** `npm test` 13 suites, 152 tests; `PUT .../drafts/:draftId` creates version 2 (source `user`); `POST .../drafts/:draftId/status` with `under-review` then `approved` approves; the outreach stage becomes `approved`; editing an approved draft makes a new `drafted` version and the stage goes back to `drafted`.

## Rest of Phase 5
23. Draft review screen (client): write a draft from the campaign page, read it with the facts used and warnings, edit, mark under review, approve (confirm warnings), withdraw approval, see the version history
Nothing is sent in Phase 5.

## Later phases
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history. Before every send: newest version only, status `approved`, outreach stage `approved`, approval fingerprint recomputed and equal, contact active and not on Do Not Contact
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
