# Next steps

- **Phase:** 7, Queue. **Current step:** 28, schedule one approved email (server side; issued, awaiting results). This step CAN send a real email, at the time the user chooses, to the user's own second address.
- **Exact next task:** user copies the Step 28 files, runs `npm test` (expect 23 suites, 418 tests), starts `npm run dev` and `npm run worker`, then in Postman: schedule an approved draft for a test contact (the user's own plus-address) 3 minutes ahead, read the schedule, cancel it, schedule again, wait, and check the Gmail Sent folder.
- **Prerequisites:** Step 27 committed (done: user reported it working). The draft must be approved, Gmail connected, Redis running.
- **Files:** server/{src/models/Schedule.js,src/queues/{jobNames,processors}.js,src/services/{schedule,queue,send,delivery,campaign,contact}.service.js,src/validators/schedule.validator.js,src/controllers/schedule.controller.js,src/routes/campaign.routes.js,src/worker.js,tests/{schedule,setup,delivery,queueConfig,queue}.test.js}
- **Expected:** a scheduled draft shows status `scheduled` and cannot be edited; cancelling hands it back as `approved`; the worker window prints `Job send_... (send) completed: sent`; the email appears in Gmail Sent once; the schedule says `done` / `sent`.

## Before Step 30 (sending window and daily limits)
Decide D-041 (opt-out sentence) and re-read Gmail's current sender requirements. Decide whether to confirm D-047 (production Redis) in Phase 11, and D-050 to D-054 once Step 28 is verified.

## Next steps (plan)
- 29: scheduling screen on the draft page (pick a time, confirm, see the status, cancel) and a worker/queue status hint
- 30: sending windows (days and hours) and a daily limit, checked by the worker at send time; a due email outside the window waits for the next one
- 31: delays between sends and a campaign view of everything scheduled

## Later phases
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, production Redis and worker hosting (D-047, KI-043), deployment, documentation
