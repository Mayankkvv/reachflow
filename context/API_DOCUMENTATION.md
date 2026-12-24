# API documentation

## Implemented and verified
### GET /
- Purpose: confirm the server runs. Auth: none. Parameters/body: none.
- 200: `{ "success": true, "message": "ReachFlow API is running" }`
- Unknown route 404: `{ "success": false, "message": "Route not found" }`
- Malformed JSON body 400: `{ "success": false, "message": "Invalid request" }`
- File: `server/src/app.js`

### GET /api/health
- Purpose: report whether the API and database work. Auth: none. Parameters/body: none.
- 200: `{ "success": true, "data": { "status": "ok", "database": "connected", "uptimeSeconds": 12 } }`
- 503: same shape with `success: false`, `status: "degraded"`, `database: "disconnected"` (not yet confirmed by user)
- Files: `server/src/routes/health.routes.js`, `server/src/controllers/health.controller.js`

### POST /api/auth/register
- Purpose: create an account. Auth: none. Limit: 10 per 15 minutes per IP.
- Body: `{ name (2-80), email, password (15-128) }`; unknown fields rejected
- 201: `{ "success": true, "message": "Account created", "data": { "user": { id, name, email, createdAt } } }`
- Errors: 400 validation (`errors: [{ field, message }]`) or malformed JSON, 409 duplicate email, 429 rate limit
- Files: `routes/auth.routes.js`, `controllers/auth.controller.js`, `services/auth.service.js`

### Rule for POST, PUT, PATCH, DELETE under /api
Send header `X-ReachFlow-Client`; requests marked cross-site or same-site are rejected. Otherwise 403. (`middleware/csrf.js`)

### POST /api/auth/login
- Auth: none. Limit: 10 failed attempts per 15 minutes. Body: `{ email, password }`
- 200: sets cookie `rf_session` (1 day); `data.user`. Errors: 400, 401, 403, 429

### GET /api/auth/me
- Auth: session cookie. 200: `data.user`. Errors: 401

### POST /api/auth/logout
- Auth: session cookie. 200; ends all sessions for the user. Errors: 401, 403

Files for these: `routes/auth.routes.js`, `controllers/auth.controller.js`, `services/auth.service.js`, `middleware/requireAuth.js`, `utils/session.js`

### GET /api/profile
- Auth: session cookie. 200: `data.profile` (null if never saved). Errors: 401

### PUT /api/profile
- Auth: session cookie + client header. Body: whole profile (replaces it); only `fullName` required; links must be http(s); unknown fields rejected
- 200: saved `data.profile`. Errors: 400, 401, 403
- Files: `routes/profile.routes.js`, `controllers/profile.controller.js`, `services/profile.service.js`, `validators/profile.validator.js`

### Resumes (session cookie required; POST and DELETE also need the client header)
| Endpoint | Success | Errors |
|---|---|---|
| GET /api/resumes | 200 `data.resumes` [{ id, fileName, size, uploadedAt }] | 401 |
| POST /api/resumes (form-data, one file in `resume`) | 201 `data.resume` | 400 not a PDF or bad form, 401, 403, 409 duplicate or 5 stored, 413 over 2 MB, 429 (20 per 15 min) |
| GET /api/resumes/:id/file | 200 PDF download | 401, 404 |
| DELETE /api/resumes/:id | 200 | 401, 403, 404 |

Files: `routes/resume.routes.js`, `controllers/resume.controller.js`, `services/resume.service.js`, `middleware/upload.js`

### Contacts (session cookie required; POST, PUT and DELETE also need the client header)
| Endpoint | Success | Errors |
|---|---|---|
| GET /api/contacts?search&relationshipType&status&page&limit (limit max 100, default 20) | 200 `data.contacts`, `data.pagination` | 400, 401 |
| POST /api/contacts | 201 `data.contact` | 400, 401, 403, 409 duplicate email |
| GET /api/contacts/:id | 200 | 401, 404 |
| PUT /api/contacts/:id (replaces the whole contact) | 200 | 400, 401, 403, 404, 409 |
| DELETE /api/contacts/:id | 200 | 401, 403, 404 |

Body: fullName*, email*, company, jobTitle, relationshipType, linkedinUrl, notes, status.
Files: `routes/contact.routes.js`, `controllers/contact.controller.js`, `services/contact.service.js`, `validators/contact.validator.js`

### POST /api/contacts/import?dryRun=true|false
- Auth: session cookie + client header. Limit: 30 per 15 minutes. Body: form-data, one CSV in `file` (UTF-8, max 1 MB, 500 rows)
- Columns: name* and email*; company, job title, relationship, linkedin, notes
- `dryRun` defaults to true (saves nothing)
- 200 `data`: dryRun, totalRows, readyCount, importedCount, preview (first 10), duplicates, invalid, ignoredColumns
- Errors: 400, 401, 403, 413, 429
- Files: `services/contactImport.service.js`, `controllers/contactImport.controller.js`, `middleware/upload.js`

### Do Not Contact (verified in Step 14; session cookie and client header required)
| Endpoint | Success | Errors |
|---|---|---|
| POST /api/contacts/:id/do-not-contact (body optional: `reason` manual or opted-out) | 200 `data.contact` with `doNotContact: true` | 400, 401, 403, 404 |
| DELETE /api/contacts/:id/do-not-contact | 200 `data.contact` with `doNotContact: false` | 401, 403, 404 |
| DELETE /api/suppressions (JSON body `{ "email": "..." }`, for people whose contact was deleted) | 200 | 400, 401, 403, 404 |

Also: every contact now has `doNotContact`; adding or editing a contact to a blocked email returns 409; CSV import reports `blocked` rows and never imports them.
Files: `services/suppression.service.js`, `controllers/suppression.controller.js`, `routes/suppression.routes.js`

### Campaigns (verified in Step 16; session cookie required; POST, PUT and DELETE also need the client header)
| Endpoint | Success | Errors |
|---|---|---|
| GET /api/campaigns?status&page&limit | 200 `data.campaigns` (each with `resume: { id, fileName }` or null) and `data.pagination` | 400, 401 |
| POST /api/campaigns | 201 `data.campaign` | 400, 401, 403 |
| GET /api/campaigns/:id | 200 `data.campaign` | 401, 404 |
| PUT /api/campaigns/:id (replaces the whole campaign; a missing `resumeId` clears the resume) | 200 `data.campaign` | 400, 401, 403, 404 |
| DELETE /api/campaigns/:id | 200 | 401, 403, 404 |

Body fields: name*, company*, roleTitle*, jobUrl, location, jobDescription, notes, resumeId (one of the user's resumes, or empty), status (active, paused, completed). A resumeId that is not the user's returns 400 on `resumeId`. `DELETE /api/resumes/:id` returns 409 while a campaign uses the resume.
Files: `routes/campaign.routes.js`, `controllers/campaign.controller.js`, `services/campaign.service.js`, `validators/campaign.validator.js`

### Outreach (verified in Step 17; session cookie required; POST and DELETE also need the client header)
| Endpoint | Success | Errors |
|---|---|---|
| POST /api/campaigns/:id/outreach, body `{ "contactIds": [up to 100 IDs] }` | 200 `data`: `added`, `alreadyLinked`, `skipped` (each `{ contactId, reason }` with reason `not-found`, `archived` or `do-not-contact`) | 400, 401, 403, 404, 409 (campaign completed) |
| GET /api/campaigns/:id/outreach?page&limit | 200 `data.outreach` (each `{ id, stage, createdAt, contact: { id, fullName, email, company, jobTitle, relationshipType, status, doNotContact } }`) and `data.pagination` | 400, 401, 404 |
| DELETE /api/campaigns/:id/outreach/:outreachId | 200 | 401, 403, 404, 409 (stage is no longer `new`) |

Also: `DELETE /api/contacts/:id` and `DELETE /api/campaigns/:id` delete the matching outreach records. Campaigns also have `jobId`.
Files: `services/outreach.service.js`, `controllers/outreach.controller.js`, `validators/outreach.validator.js`

### Drafts (Step 21, verified; session cookie required; POST and PUT also need the client header)
| Endpoint | Success | Errors |
|---|---|---|
| POST /api/campaigns/:id/outreach/:outreachId/drafts (no body; writes the next version with the AI; limited to 30 per user per 15 minutes) | 201 `data.draft`: `id`, `outreachId`, `version`, `status` (`drafted`), `source`, `subject`, `body`, `createdAt`, `ai` (`model`, `personalizationReason`, `factsUsed` `[{id,text}]`, `missingInfo`, `unsupportedClaims`, `warnings`) | 401, 403, 404, 409 (campaign not active, person past drafting, contact archived or on Do Not Contact, profile not saved, a draft was just created), 429 (our limit or Groq's), 502 (AI unusable or unreachable), 503 (no `GROQ_API_KEY`) |
| GET /api/campaigns/:id/outreach/:outreachId/drafts | 200 `data.drafts` (newest version first, at most 50) and, since Step 23, `data.person`: `outreachId`, `stage`, `contact` (`id`, `fullName`, `company`, `jobTitle`, `relationshipType`, `status`, `doNotContact`) or `null` when the contact was deleted; never the email address or notes | 401, 404 |

Files: `routes/campaign.routes.js`, `controllers/draft.controller.js`, `services/{draft,draftPrompt}.js`, `validators/aiDraft.validator.js`. Deleting a contact or campaign also deletes its drafts.

### Draft review (Step 22, verified; only the newest version can be changed; the campaign must be active)
| Endpoint | Success | Errors |
|---|---|---|
| PUT /api/campaigns/:id/outreach/:outreachId/drafts/:draftId, body `{ subject, body }` (saves a NEW version, `source: "user"`, `basedOnVersion`; an approved person goes back to `drafted`) | 201 `data.draft` | 400 (also for extra fields), 401, 403, 404, 409 (nothing changed, older version, campaign not active, person past drafting) |
| POST /api/campaigns/:id/outreach/:outreachId/drafts/:draftId/status, body `{ status: "under-review" \| "approved", acknowledgeWarnings?: boolean }` | 200 `data.draft` | 400, 401, 403, 404, 409 |

Rules: `drafted` to `under-review` to `approved` only; `approved` to `under-review` withdraws the approval. Approving needs: draft under review, outreach stage `drafted`, contact active and not on Do Not Contact, no placeholder text (never allowed), and `acknowledgeWarnings: true` when there are warnings or unsupported claims (the 409 lists them in `errors`). Draft fields added: `basedOnVersion`, `warnings`, `history` (`[{status, at}]`), `approval` (`null` or `{ approvedAt, acknowledgedWarnings, current }`; `current` is true only for the newest version while the recipient email, text and campaign resume are unchanged). The fingerprint is never sent to the browser.

### Gmail connection (Step 24, verified by the user; login cookie required; POST and DELETE also need the client header)
| Endpoint | Success | Errors |
|---|---|---|
| GET /api/gmail | 200 `data.configured` (are the Google settings present) and `data.account`: `null` or `{ email, status` (`connected` or `needs-reconnect`)`, canSend, connectedAt, lastCheckedAt }`. Never any token | 401 |
| POST /api/gmail/connect | 200 `data.url` (the Google consent address) and sets the private `rf_gmail_state` cookie | 401, 403, 503 (not set up) |
| GET /api/gmail/callback?code&state (Google sends the browser here; not called by the app) | 302 to `/gmail?result=` with `connected`, `denied`, `state`, `scope`, `no-refresh`, `failed` or `login` | none: always a redirect |
| POST /api/gmail/check (asks Google for a fresh access token; sends nothing) | 200 message | 401, 403, 409 (not connected, access ended, token unreadable), 502, 503 |
| DELETE /api/gmail (cancels the permission at Google, best effort, and deletes the saved token) | 200 message (says if Google could not be told) | 401, 403, 404 |

Limit: 30 requests per user per 15 minutes (not on the callback). Files: `routes/gmail.routes.js`, `controllers/gmail.controller.js`, `services/{google,gmail}.service.js`, `utils/tokenCrypto.js`, `models/GmailAccount.js`.

### Sending (Step 25, verified by the user; login cookie required; the campaign must be active)
| Endpoint | Success | Errors |
|---|---|---|
| GET /api/campaigns/:id/outreach/:outreachId/drafts/:draftId/send-preview (sends nothing) | 200 `data.preview`: `{ ready, problems[], from, to, subject, attachment: { fileName, size } or null, previousAttempt: { at, note } or null }` | 401, 404 |
| POST /api/campaigns/:id/outreach/:outreachId/drafts/:draftId/send, body `{ "confirm": true }` and the client header. THIS SENDS A REAL EMAIL | 201 `data.sent`: `{ status, sentAt, from, to, subject, attachment }` | 400 (no `confirm: true`, extra fields), 401, 403, 404, 409 (`errors[].message` lists the problems; also a second send), 429 (20 per user per 15 minutes), 502 (Gmail refused: nothing was sent, can retry; or outcome unknown: may have been sent, check the Sent folder, not retried) |

Rules: only the newest draft version, with draft and outreach stage `approved` and a matching approval fingerprint; contact active and not on Do Not Contact; no placeholder text or line break in the subject; Gmail connected with the send permission; the campaign's resume must still exist (attached when the campaign has one). One email per person: the `Message` row is created before Gmail is called. Files: `routes/campaign.routes.js`, `controllers/send.controller.js`, `services/{send,mime,google}.service.js`, `validators/send.validator.js`, `models/Message.js`.

### Delivery check (Step 26, issued, NOT yet verified; login cookie required; POST also needs the client header)
| Endpoint | Success | Errors |
|---|---|---|
| GET /api/campaigns/:id/outreach/:outreachId/delivery (also repairs a person whose email was recorded as sent but whose draft or stage still say `approved`) | 200 `data.delivery`: `null` (nothing was tried) or `{ status (sending, sent, failed, unknown), from, to, subject, sentAt, at, needsCheck, inProgress, canResolve }`. Never the Gmail ids | 401, 404 |
| POST /api/campaigns/:id/outreach/:outreachId/delivery/resolve, body `{ "outcome": "sent" \| "not-sent", "confirm": true }`. Changes ReachFlow's record only; sends nothing | 200 `data.delivery` | 400 (bad body), 401, 403, 404 (nothing was tried), 409 (already settled; a send still in progress; just updated), 429 (30 per user per 15 minutes) |

Rules: only a record that says `unknown`, or `sending` for more than 5 minutes, can be resolved. `sent` records it as sent (note: you confirmed it was sent) and sets the draft and the person to `sent`; no Gmail ids exist for it. `not-sent` makes the record `failed`, so the user may send again on the same record. Files: `controllers/delivery.controller.js`, `services/delivery.service.js`, `validators/delivery.validator.js`.

## Queue (Step 27, verified by the user)
All need a login and the `X-ReachFlow-Client` header. 60 requests per user per 15 minutes.

| Endpoint | Success | Errors |
|---|---|---|
| GET /api/queue | 200 `data`: `{ configured: false, connected: false }` (no `REDIS_URL`), `{ configured: true, connected: false }` (Redis not answering within 3 seconds), or `{ configured: true, connected: true, counts: { waiting, active, delayed, completed, failed }, redis: { version, evictionPolicy, evictionOk, persistenceOn } }`. `redis` values are `null` when the host blocks INFO. Never returns the address, a password or error text | 401, 429 |
| POST /api/queue/ping (no body) | 202 `data.jobId` (`ping_<uuid>`). Adds one harmless job; the worker answers it. Sends nothing | 401, 429, 503 (no `REDIS_URL`, or Redis not ready; nothing was added) |
| GET /api/queue/ping/:jobId | 200 `data`: `{ jobId, state (waiting, active, completed, failed), result (`{ pong, handledAt }` when completed, else null), failed }` | 401, 404 (not found, another user's job, wrong id shape, or not a ping), 429, 503 |

Files: `routes/queue.routes.js`, `controllers/queue.controller.js`, `services/queue.service.js`, `queues/{outreachQueue,processors}.js`, `config/redis.js`. A finished ping is kept for one hour.

## Scheduling (Step 28, verified; used by the Step 29 screen)
Needs a login and the `X-ReachFlow-Client` header on changes. Nothing is sent by these routes: the worker sends at the chosen time, after the same checks as Send.

| Endpoint | Success | Errors |
|---|---|---|
| GET /api/campaigns/:id/outreach/:outreachId/schedule | 200 `data.schedule`: `null` or `{ status (scheduled, running, done, cancelled, missed), sendAt, draftVersion, outcome (sent, refused, unknown, blocked, or null), note, canCancel, history: [{ status, at, note }] }`. Also puts a draft and person back to `approved` if an ended schedule left them frozen. Never returns ids or the run id | 401, 404 |
| POST /api/campaigns/:id/outreach/:outreachId/drafts/:draftId/schedule, body `{ "sendAt": "2026-12-20T09:30:00+05:30", "confirm": true }` | 201 `data.schedule`. The draft and the person become `scheduled`; one delayed job is added | 400 (bad body; time less than 2 minutes or more than 7 days ahead), 401, 403, 409 (the same problems list as send-preview; already scheduled or running; the draft changed meanwhile), 429 (20 per user per 15 minutes, shared with Send), 503 (queue not set up or not ready: nothing was changed) |
| DELETE /api/campaigns/:id/outreach/:outreachId/schedule | 200 `data.schedule` (`cancelled`); the draft and person go back to `approved`; the job is removed (best effort; it could not send anyway) | 401, 403, 404 (no schedule), 409 (running, done, cancelled or missed) |

Worker result of a due schedule (`done` with `outcome`): `sent`; `refused` (Gmail said no, nothing sent); `unknown` (may have been sent, use the delivery check of Step 26); `blocked` (a safety check stopped it, for example Do Not Contact, edited text, Gmail disconnected; nothing sent). A schedule more than an hour late becomes `missed`. Files: `routes/campaign.routes.js`, `controllers/schedule.controller.js`, `services/schedule.service.js`, `validators/schedule.validator.js`, `models/Schedule.js`.

## Sending settings (Step 31, verified; `minGapMinutes` added in Step 32)
- `GET /api/settings/sending` -> `data.settings` `{ timeZone, days (0 = Sunday), startTime, endTime ("24:00" allowed), dailyLimit, minGapMinutes (0 to 240), saved, summary, maxDailyLimit }`. `saved: false` means these are the defaults.
- `PUT /api/settings/sending` (client header needed) body: the six fields, nothing else -> 200 with the saved settings. 400 for an unknown time zone, no days, a bad time, end not after start, limit outside 1 to 50, or an extra field.
- New 409 reasons on `POST .../schedule`, `GET .../send-preview` and `POST .../send`: "outside your sending hours (...)" (scheduling and the worker only) and "Your daily limit of N emails is reached ...".

## Scheduled overview (Step 32, issued; not yet verified by the user)
- `GET /api/schedules` -> `data` `{ upcoming: [item], recent: [item], today: { sent, limit } }`. Item: `{ id, campaignId, outreachId, campaignName, contactName, status, sendAt, outcome, note, draftVersion }`. `upcoming` = scheduled or running, soonest first (max 100). `recent` = done, cancelled or missed, newest change first (max 50). A deleted campaign or contact shows as "Deleted campaign" or "Deleted contact". No draft text, tokens or run ids are returned.
- New 409 reason on scheduling, send preview and send: "Another email is sent or scheduled within N minutes of that time" (scheduling) or "Another email went out less than N minutes ago" (Send now and the worker).

## Replies (Step 33, issued; not yet verified by the user; login cookie required; POST also needs the client header)
- `GET /api/campaigns/:id/outreach/:outreachId/replies` returns `{ replies: [{ id, kind, fromAddress, receivedAt, detectedAt }] }` from ReachFlow's own records (`kind`: `reply`, `auto-reply`, `bounce`). Never contacts Google.
- `POST /api/campaigns/:id/outreach/:outreachId/replies/check` asks Gmail about the one saved thread of the sent email and returns `{ found, added, checkedAt, replies }` with a message ("Found N new messages", "Nothing new", "Gmail could not find that email thread"). 409 if there is no sent email, Gmail is missing or ended, or the read permission is missing (reconnect); 409 if Gmail refuses the read; 502 if Gmail fails. Rate limited like the other Gmail calls. Changes nothing except the saved reply records.
- `GET .../replies` also returns `lastCheckedAt` (when Gmail was last asked, by the button or the worker; null if never). `Message.replyCheckedAt` is saved by both.
- `GET /api/gmail` now also returns `canRead` in `account`.

## Response format
`{ success, message?, data? }`

## Planned (do not exist)
/api/followups, /api/analytics
