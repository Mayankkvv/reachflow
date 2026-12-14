# Next steps

- **Phase:** 6, Gmail. **Current step:** 24, connect Gmail (OAuth, encrypted refresh token). Nothing is sent in this step.
- **Exact next task:** user creates the Google Cloud project and OAuth client (SETUP_GUIDE.md), adds the four settings to `server/.env`, runs Step 24 (server tests, then the Gmail page: connect, check connection, disconnect) and shares results.
- **Prerequisites:** Step 23 committed (done); a Google account to use as the sender and as the test user.
- **Files:** server/{src/config/env.js,src/utils/tokenCrypto.js,src/models/GmailAccount.js,src/services/{google,gmail}.service.js,src/controllers/gmail.controller.js,src/routes/gmail.routes.js,src/middleware/rateLimit.js,src/app.js,tests/{setup,tokenCrypto,google,gmail}.test.js,.env.example}; client/src/{api/gmail.js,pages/GmailPage.jsx,components/Layout.jsx,App.jsx}
- **Expected:** `npm test` 17 suites, 203 tests; Gmail page shows the connected address; the saved token in MongoDB starts with `v1.`.

## Rest of Phase 6 (plan, not final)
25. Send one approved email by hand: build the MIME message with the resume attached, send with `users.messages.send`, record a `Message` row and an audit trail, strict pre-send checks (newest version only, draft and outreach `approved`, fingerprint recomputed, contact active and not on Do Not Contact, not already sent). No queue yet.
26. Send state machine and "unknown outcome" handling so a timeout never causes a duplicate send.

## Later phases
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
