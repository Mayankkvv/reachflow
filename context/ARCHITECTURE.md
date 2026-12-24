# Architecture

## Current (verified through Step 33; Step 34 issued, not yet verified)
- `client/`: React + Tailwind + React Router; Axios calls `/api` through the Vite proxy; status page, auth screens, profile, resumes, contacts (with CSV import and Do Not Contact controls) and campaigns pages. `AuthProvider` restores the session with `/api/auth/me`; route guards are convenience only.
- Scheduling screen (Step 29, issued, not yet verified): `components/SchedulePanel.jsx` on `pages/DraftPage.jsx`, `api/schedule.js`, `lib/scheduleTime.js`. The page asks delivery, then schedule, then campaign and drafts; the panel only asks the server, which has the last word on time limits and checks.
- Sending hours and daily limit (Step 31, verified; Step 32 adds the gap, issued, not yet verified): `utils/sendWindow.js` (pure time maths with Intl, no library), `models/SendSettings.js`, `services/sendSettings.service.js`, checked inside `loadSendContext` in `send.service.js`; `schedule.service.js` passes the chosen time. Client: `pages/SendSettingsPage.jsx`.
- Scheduled overview (Step 32, issued, not yet verified): `services/overview.service.js` reads the user's schedules plus campaign and contact names; client `pages/ScheduledPage.jsx`. Read-only.
- Reply checking (Step 33, issued, not yet verified): scopes are now `openid email gmail.send gmail.metadata` (D-061). `google.service.getThreadMetadata` reads ONE thread (`threads.get`, `format=metadata`, a short list of headers, no Subject); 404 is `{found:false}`, 401/403/other failures throw so "could not look" is never shown as "no reply". `utils/replyClassify.js` tells reply, auto-reply and bounce from labels and headers only. `services/reply.service.js` finds the sent `Message` with a thread id, requires a connected account with `canRead`, and upserts `Reply` rows (unique per Gmail message). Nothing else is changed (D-063). Client: `components/RepliesPanel.jsx` on the draft page once the email is sent.
- Reply polling (Step 34, issued, not yet verified): `services/replyPoll.service.js` `pollReplies`, started by a timer in `worker.js` (not a queue job). `reply.service.recordThread` is the single place that asks Gmail about a thread and saves `Reply` rows, used by both the button and the poll. See D-064.
- `server/`: Express 5, ES modules, port 5000.
  - `server.js` connects to MongoDB, then listens; closes cleanly on SIGINT/SIGTERM.
  - Layers: routes -> middleware (rate limit, validate) -> controllers -> services -> models.
  - `middleware/errorHandler.js` returns consistent errors; `utils/AppError.js` for expected ones.
- Resume uploads go through Multer in memory into the `resumes` collection.
- Contacts API with owner-scoped queries; CSV import uses upserts so existing contacts are never overwritten.
- Campaigns API (Step 16, verified): owner-scoped; a campaign may use only the user's own resume, and a resume used by a campaign cannot be deleted.
- Outreach (Step 17, verified): one record per contact and campaign; linking skips archived, Do Not Contact and unknown contacts and reports why; deleting a contact or campaign deletes its outreach records.
- Do Not Contact: keyed email fingerprints in `suppressions` (Step 14, verified); checked when adding, editing and importing contacts. Phase 6 must check it before every send.
- MongoDB Atlas with `users`, `resumes`, `contacts`, `suppressions`, `campaigns` and `outreach`. Tests in `server/tests/` (Jest + Supertest, database calls stubbed).
- Auth: login sets a signed JWT in an httpOnly cookie; `requireAuth` checks the signature, that the user exists and `tokenVersion`; `csrf.js` guards state-changing requests.
- Draft review screen (Step 23, verified): `pages/DraftPage.jsx` at `/campaigns/:id/people/:outreachId` loads the campaign and `GET .../drafts` (`person` and `drafts`) together; the newest version is shown by `DraftView`, edited in `DraftEditor` (saves a new version), approved in `ApprovePanel` (warnings need a ticked box); older versions are read only (`DraftVersions`). Button states mirror the server rules, the server decides. `api/drafts.js` holds the four calls. Nothing is sent from this page.
- Gmail connection (Step 24, verified by the user): `services/google.service.js` talks to Google with plain `fetch` (consent address, code exchange, refresh, revoke; scopes `openid email gmail.send` (and `gmail.metadata` from Step 33); id_token read only for the verified email and audience). `services/gmail.service.js` saves the connection, gives `getAccessToken(userId)` (used by sending later) and handles check and disconnect. The refresh token is encrypted by `utils/tokenCrypto.js` before it reaches `models/GmailAccount.js`. The callback is protected by a private state cookie (D-034). The Gmail page is `pages/GmailPage.jsx`.
- AI client (Step 20, verified): `services/groq.service.js` calls Groq with plain `fetch`, strict JSON-schema output, retries only on 429, 5xx and network errors, and never logs prompts or the key. Unit tests use a fake `fetch`.
- Drafts (Step 21, verified): `services/draftPrompt.js` turns the profile, contact and campaign into numbered facts (no email address, notes and job description marked untrusted, sent as JSON in the user message); `services/draft.service.js` calls the AI, `validators/aiDraft.validator.js` checks the answer with Zod, rejects cited facts that do not exist and adds warnings (placeholders, links not in trusted facts, email addresses); each result is a new `Draft` version. Nothing is sent.
- Review and approval (Step 22, verified): `services/draftReview.service.js`. Editing creates a new `user` version (the old text is never changed). Statuses move only drafted -> under-review -> approved (and approved -> under-review to withdraw), each as one atomic update that only works from the expected status. Approving stores a SHA-256 fingerprint (`utils/approvalHash.js`) of recipient, subject, text and resume. Text with placeholders can never be approved; warnings and unsupported claims need the user's confirmation; Do Not Contact and archived contacts block approval. Only the newest version can be changed.
- Sending one email (Step 25, verified by the user): `services/send.service.js` builds one list of problems (preview and send share it). `send` builds the MIME message first (`mime.service.js`, nodemailer MailComposer, resume attached) and gets an access token, then takes the send slot by creating the `Message` row (`sending`; unique per person), then calls `google.service.sendMessage`. Outcomes: `sent` (row `sent`, draft and stage `sent`), `rejected` (row `failed`, user may retry on the same row), `unknown` (row `unknown`, never retried). `confirm: true` is required. Client: `SendPanel` on the draft page (preview, then a second confirmation click).
- Delivery check (Step 26, verified by the user): `services/delivery.service.js`. `getDelivery` reads the person's send record (and repairs draft and stage if a sent email was not reflected there); `resolveDelivery` lets the user, after looking in their Gmail Sent folder, mark an `unknown` (or a `sending` older than 5 minutes) record as `sent` or `failed`, as one conditional update. It never calls Google. The draft page asks for the delivery first, freezes the draft while the record is `sending`, `unknown` or `sent`, and shows `DeliveryPanel`.
- Queue foundation (Step 27, verified by the user): optional `REDIS_URL` (`config/env.js`, parsed by `config/redis.js`; `rediss://` turns on TLS). `queues/outreachQueue.js` creates the BullMQ `Queue` named `outreach` (key prefix `reachflow`) the first time it is needed; default job options `attempts: 1` and bounded `removeOnComplete` (last 100 or 1 hour) and `removeOnFail` (last 1000 or 7 days). Its connection has `enableOfflineQueue: false` so a request fails at once when Redis is down; every queue call waits at most 3 seconds, and a job is added only after `waitUntilReady()`. `queues/processors.js` holds what the worker does (`ping` only; an unknown job fails). `worker.js` is a separate program (`npm run worker`): BullMQ `Worker`, concurrency 1, `maxRetriesPerRequest: null`, error handlers, closes cleanly on Ctrl+C. `services/queue.service.js` gives status (BullMQ job counts plus a short-lived ioredis connection for INFO: version, eviction policy, persistence), enqueue ping and read ping (owner only). `server.js` closes the queue on shutdown. `npm run queue:check` tests the user's own Redis end to end.
- Scheduled sending (Step 28, verified): `services/schedule.service.js` and `models/Schedule.js`. `createSchedule`: checks the time (2 minutes to 7 days ahead), that the queue is ready, then the same problems list as a send; claims the person's schedule row (unique index), moves the draft `approved -> scheduled` with a conditional update that includes the approval hash, the person's stage likewise, then adds a delayed `send` job (`jobId = send_<runId>`, data = `scheduleId` and `runId` only). Any failure undoes the earlier steps. `cancelSchedule` is one conditional update (`scheduled -> cancelled`) followed by handing the draft back and removing the job (best effort). The worker (`worker.js`, now connected to MongoDB too) runs `processSendJob`: claim (`scheduled -> running` for the same `runId`), early reminder handed back, more than an hour late marked `missed`, otherwise `send.service.sendScheduled`, which reloads everything with `loadSendContext(..., { scheduled: true })` and calls `performSend` (the same claim-before-send code as Step 25). Results are recorded on the schedule; anything but `sent` hands the draft back to `approved`; nothing is retried. `reconcileSchedules` runs at worker start and every 5 minutes (D-053). `send.service.js` was split into `loadSendContext`, `performSend` (returns a plain result), `sendDraft` (maps results to HTTP errors) and `sendScheduled`.
- No Telegram integration.

## Planned (NOT implemented)
Modular monolith: one backend codebase, two processes (API and worker).

```mermaid
flowchart LR
  UI[React client] -->|REST /api| API[Express API]
  API --> DB[(MongoDB Atlas)]
  API --> AI[Groq API]
  API -->|add job| R[(Redis / BullMQ)]
  R --> W[Worker]
  W --> DB
  W --> G[Gmail API]
  API --> G
  W --> T[Telegram]
```

### Layers
routes → controllers (HTTP) → services (business logic) → models. Workers call the same services.

### Folders
```
client/src/  api/ components/ pages/ hooks/ context/ lib/
server/src/  config/ routes/ controllers/ services/ models/ middleware/
             validators/ utils/ queues/ workers/ app.js server.js worker.js
server/tests/
```
Folders are created when first needed.

### Authentication
Email + password, hashed; JWT in an httpOnly cookie. Same origin through the Vite proxy (local) and a Vercel rewrite (production). Google OAuth only connects Gmail.

### AI drafting
Service builds a prompt from profile, contact and campaign (all treated as data) → Groq returns JSON → schema validation and code checks (job ID, links, numbers) → saved as a Draft → human review.

### Sending
```mermaid
stateDiagram-v2
  [*] --> queued: approved draft
  queued --> sending: atomic claim
  sending --> sent: Gmail returns ids
  sending --> failed: definite rejection
  sending --> unknown: timeout or crash
  unknown --> sent: found in Sent mail
  unknown --> needs_review: cannot confirm
  failed --> queued: safe retry
```
Before every send, re-check: approval hash matches, not suppressed, no reply, within window and daily limit.

### Reply detection
Poll only stored thread IDs. Distinguish human replies from auto-replies and bounces. A reply cancels pending follow-ups. Later: History API + Pub/Sub push.

### Follow-ups
Due check → draft generated → user notified → approval → send. Never automatic.
