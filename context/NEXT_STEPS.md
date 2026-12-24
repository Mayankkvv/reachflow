# Next steps

- **Phase:** 8, Reply detection. **Current step:** 34, the worker looks for replies by itself (issued, awaiting results). Needs the Step 33 setup (Gmail reconnected with the read permission) and a second Gmail address that can reply.
- **Exact next task:** user copies the Step 34 files, runs `npm test` in `server/` (expect 29 suites, 553 tests), `npm run lint` and `npm run build` in `client/`, starts the API and `npm run worker`, sends a real email to their own second address, replies from it, waits for the worker (first look one minute after start, then every 10 minutes, each thread at most every 30 minutes), and reloads the person's page: the reply appears and "Last checked" is filled in. The worker log prints "Reply check: N threads asked, N new messages".
- **Prerequisites:** Step 33 committed (user reported it working on 2026-12-24).
- **Files:** server/{src/worker.js,src/services/{reply,replyPoll}.service.js,src/models/Message.js,tests/{reply,replyPoll}.test.js}, client/src/{api/replies.js,components/RepliesPanel.jsx}
- **Expected:** replies are found without pressing the button; a person with a real reply or a bounce is not asked about again; nothing but reply records and the check time changes.

## Next steps (plan)
- 34 (current): polling in the worker (D-064)
- 35: what a reply does: stop follow-ups, stage `replied`, notification, Do Not Contact suggestion (D-063)

## Later phases
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, production Redis and worker hosting (D-047, KI-043), deployment, documentation
