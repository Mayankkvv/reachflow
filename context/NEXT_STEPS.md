# Next steps

- **Phase:** 7, Queue. **Current step:** 27, queue foundation (issued, awaiting results). Nothing is sent by this step.
- **Exact next task:** user installs a local Redis (Memurai Developer, SETUP_GUIDE.md), adds `REDIS_URL` to `server/.env`, copies the Step 27 files, adds two scripts to `server/package.json`, runs `npm install bullmq ioredis`, then `npm test` (expect 22 suites, 342 tests), `npm run queue:check`, and the Postman checks with `npm run worker` running and stopped.
- **Prerequisites:** Step 26 committed (done: user reported it done).
- **Files:** server/{package.json,src/config/{env,redis}.js,src/queues/{outreachQueue,processors}.js,src/services/queue.service.js,src/controllers/queue.controller.js,src/routes/queue.routes.js,src/middleware/rateLimit.js,src/app.js,src/server.js,src/worker.js,scripts/check-queue.mjs,tests/{queue,queueOff,queueConfig}.test.js}
- **Expected:** `GET /api/queue` shows connected counts and `noeviction`; a ping stays `waiting` without the worker and becomes `completed` with it; with Redis stopped the API answers 503 at once and recovers when Redis returns.

## Before sending from the queue (next Phase 7 steps)
Decide D-041 (opt-out sentence) and re-read Gmail's current sender requirements. Decide whether to confirm D-046 to D-049 (still Proposed).

## Later phases
7. Queue (continued): a send job that re-checks everything and uses the same claim-before-send and unknown-outcome rules; scheduling, windows, daily limits, delays; reconciliation and rebuilding jobs from MongoDB (KI-044)
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, production Redis and worker hosting (D-047, KI-043), deployment, documentation
