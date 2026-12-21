# Next steps

- **Phase:** 7, Queue. **Current step:** 30, opt-out line in every email (issued, awaiting results). Sending a test email CAN send a real email to the user's own second address.
- **Exact next task:** user copies the Step 30 files, runs `npm test` in `server/` (expect 23 suites, 423 tests) and `npm run lint` and `npm run build` in `client/`, then sends one approved email to their own plus-address and checks that the Send panel shows the exact text and that the received email ends with `--` and the opt-out line.
- **Prerequisites:** Step 29 committed (user reported it working on 2026-12-20).
- **Files:** server/{src/utils/optOut.js,src/services/send.service.js,tests/send.test.js}, client/src/components/{SendPanel,SchedulePanel}.jsx
- **Expected:** the draft text and approval are unchanged; the email that arrives ends with a blank line, `--`, and the opt-out sentence, once.

## Before Step 31 (sending window and daily limits)
D-041 is decided (yes). Decide whether to confirm D-047 (production Redis) in Phase 11.

## Next steps (plan)
- 29 (done): scheduling screen on the draft page
- 30 (current): opt-out line in every email (D-041)
- 31: sending windows (days and hours) and a daily limit, checked by the worker at send time; a due email outside the window waits for the next one
- 32: delays between sends and a campaign view of everything scheduled

## Later phases
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, production Redis and worker hosting (D-047, KI-043), deployment, documentation
