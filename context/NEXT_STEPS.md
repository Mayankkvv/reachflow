# Next steps

- **Phase:** 8, Reply detection. **Current step:** 33, header-only Gmail read permission and a manual reply check (issued, awaiting results). Needs a real second Gmail address that can reply, and the user's own Google Cloud project.
- **Exact next task:** user adds the `gmail.metadata` scope in Google Cloud (Google Auth Platform, Data Access), copies the Step 33 files, runs `npm test` in `server/` (expect 28 suites, 542 tests) and `npm run lint` and `npm run build` in `client/`, disconnects and connects Gmail again (ticking the new permission), sends a real email to their own second address (or opens a person already emailed), replies from that address, then presses Check Gmail for replies on the person's page.
- **Prerequisites:** Step 32 committed (user reported it working on 2026-12-23).
- **Files:** server/{src/services/{google,gmail,reply,contact,campaign}.service.js,src/models/Reply.js,src/utils/replyClassify.js,src/controllers/reply.controller.js,src/routes/campaign.routes.js,tests/{setup,google,gmail,reply,replyClassify}.test.js}, client/src/{api/replies.js,components/{RepliesPanel,DeliveryPanel}.jsx,pages/{DraftPage,GmailPage}.jsx}
- **Expected:** the Gmail page shows "Reply checking is allowed" after reconnecting; the Replies panel appears after an email is sent; pressing Check lists a real reply as Reply, an out-of-office as Automatic answer and a failed delivery as Could not be delivered; pressing again adds nothing twice; nothing else changes (the person stays at stage sent, no follow-up, no Do Not Contact).

## Next steps (plan)
- 33 (current): permission, Reply record, manual check for one person
- 34: polling worker job over tracked threads only (D-061), at a gentle rate, never for threads that already have a stop condition
- 35: what a reply does: stop follow-ups, stage `replied`, notification, Do Not Contact suggestion (D-063)

## Later phases
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, production Redis and worker hosting (D-047, KI-043), deployment, documentation
