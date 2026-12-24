# Progress log (append only, verified milestones)

Entry format: date, phase, step, what, files, tests, results, commit hash, limitations.

## 2026-12-10, Phase 1, Step 1: project initialization
- What: Git repo, Vite React client, Express server, .gitignore, context folder
- Files: .gitignore, README.md, client/, server/{package.json,.env.example,src/app.js,src/server.js}, context/
- Result: user confirmed done (detailed output not shared)
- Commit: not recorded

## 2026-12-10, Phase 1, Step 2: MongoDB Atlas and health check
- What: env validation, Mongoose connection, graceful shutdown, GET /api/health
- Files: server/src/{config/env.js,config/db.js,controllers/health.controller.js,routes/health.routes.js,app.js,server.js}, .env.example
- Tests: user reported the health check works
- Limitations: 503 path (database offline) not reported by user; no automated tests yet
- Commit: not recorded

## 2026-12-10, Phase 1, Step 3: React connected to API
- What: Tailwind, React Router, Axios, Vite proxy, status page
- Files: client/vite.config.js, client/src/{main.jsx,App.jsx,index.css,api/,components/,pages/}
- Result: user moved on without reporting the tests. NOT yet counted as verified
- Commit: not recorded

## 2026-12-10, Phase 2, Step 4: user registration
- What: User model, POST /api/auth/register, Zod validation, Argon2id, rate limit, error handler
- Files: server/src/{models,validators,middleware,services,utils}/, auth controller and routes, app.js, tests/auth.register.test.js
- Tests: `npm test` 7/7 passed on user's machine; user reported all Postman checks passed
- Commit: not recorded

## 2026-12-10, Phase 2, Step 5: login sessions
- What: JWT in httpOnly cookie, login, me, logout with token version, CSRF check, JWT_SECRET validation
- Files: server/src/{config/env.js,models/User.js,utils/session.js,middleware/}, auth validator/service/controller/routes, app.js, tests/
- Tests: user reported all results passed (13 automated tests and Postman checks)
- Commit: not recorded

## 2026-12-11, Phase 2, Step 6: register and login screens (also confirms Step 3)
- What: AuthProvider, route guards, login and register forms, dashboard placeholder, logout
- Files: client/src/{main.jsx,App.jsx,api/,context/,hooks/,components/,pages/}
- Tests: user reported everything passed (browser checks including /status)
- Issue met: server could not reach Atlas until the network access / connection was sorted out
- Commit: not recorded

## 2026-12-11, Phase 2, Step 7: master profile API
- What: embedded profile schema, GET/PUT /api/profile, validation
- Files: server/src/{models/profile.schema.js,models/User.js,validators/profile.validator.js,services/profile.service.js,controllers/profile.controller.js,routes/profile.routes.js,app.js}, tests/profile.test.js
- Tests: user reported all tests passed
- Commit: not recorded

## 2026-12-11, Phase 2, Step 8: master profile screen
- What: profile form with projects, experience and links
- Files: client/src/{api/profile.js,lib/profileForm.js,components/{FormField,FormSection,ListSection,Layout}.jsx,pages/ProfilePage.jsx,App.jsx}
- Tests: user reported it worked
- Commit: not recorded

## 2026-12-11, Phase 2, Step 9: resume upload and storage (Phase 2 complete)
- What: Resume model, upload/list/download/delete API (PDF only, 2 MB, 5 per user), Resumes page
- Files: server/src/{models/Resume.js,middleware/{upload,rateLimit}.js,services/resume.service.js,controllers/resume.controller.js,routes/resume.routes.js,app.js}, tests/resume.test.js, client/src/{api/resumes.js,pages/ResumesPage.jsx,components/Layout.jsx,App.jsx}
- Tests: user reported it worked
- Commit: not recorded

## 2026-12-11, Phase 3, Step 10: contacts API
- What: Contact model, create/list/read/update/delete, search, filters, pagination; shared validator helpers
- Files: server/src/{models/Contact.js,validators/{common.js,contact.validator.js,profile.validator.js},middleware/validate.js,services/contact.service.js,controllers/contact.controller.js,routes/contact.routes.js,app.js}, tests/contact.test.js
- Tests: user reported Step 10 done (detailed output not shared)
- Commit: not recorded

## 2026-12-11, Phase 3, Step 11: contacts screen
- What: list with search, filters and pages; add, edit, archive and delete
- Files: client/src/{api/contacts.js,lib/contactOptions.js,components/{ContactForm,Layout}.jsx,pages/ContactsPage.jsx,App.jsx}
- Tests: user reported the step done (detailed output not shared)
- Commit: not recorded

## 2026-12-11, Phase 3, Step 12: CSV import API
- What: POST /api/contacts/import with preview (default) and import; row validation; duplicates never overwritten
- Files: server/src/{middleware/{upload,rateLimit}.js,validators/contact.validator.js,services/contactImport.service.js,controllers/contactImport.controller.js,routes/contact.routes.js}, tests/contactImport.test.js
- Issue met: all test suites failed because rateLimit.js had not been replaced (missing `importLimiter`); fixed by replacing the file
- Tests: user reported all tests passed
- Commit: not recorded

## 2026-12-12, Phase 3, Step 13: CSV import screen
- What: Import CSV tab with preview, confirm, template download
- Files: client/src/{api/contacts.js,components/ContactsTabs.jsx,pages/ImportContactsPage.jsx,App.jsx}
- Tests: user reported all passed and committed it
- Commit: not recorded

## 2026-12-12, Phase 3, Step 14: Do Not Contact backend
- What: suppressions collection with HMAC email fingerprints; mark and allow endpoints; blocks adding, editing to, and importing a blocked email; block survives contact deletion
- Files: server/src/{config/env.js,models/Suppression.js,services/{suppression,contact,contactImport}.service.js,validators/suppression.validator.js,controllers/{contact,suppression}.controller.js,routes/{contact,suppression}.routes.js,app.js}, tests/{setup,contact,contactImport,suppression}.test.js; new env var SUPPRESSION_KEY
- Tests: user reported all Postman checks passed, then pushed to GitHub
- Commit: not recorded

## 2026-12-12, Phase 3, Step 15: Do Not Contact screen (Phase 3 complete)
- What: Do Not Contact badge, block and allow-again buttons, delete warning for blocked contacts, blocked rows in the CSV import report
- Files: client/src/{api/contacts.js,pages/ContactsPage.jsx,pages/ImportContactsPage.jsx}
- Tests: user reported all tests passed (browser checks, lint, build) and pushed to GitHub
- Commit: not recorded

## 2026-12-12, Phase 4, Step 16: campaigns API
- What: Campaign model; create, list (status filter, pages), read, replace and delete; a campaign can use only the user's own resume; a resume used by a campaign cannot be deleted (409)
- Files: server/src/{models/Campaign.js,validators/campaign.validator.js,services/{campaign,resume}.service.js,controllers/campaign.controller.js,routes/campaign.routes.js,app.js}, tests/{campaign,resume}.test.js
- Issue met: one resume test timed out because tests/resume.test.js had not been replaced; fixed by replacing the file
- Tests: user reported all tests passed (66) and the Postman checks worked
- Commit: not recorded

## 2026-12-12, Phase 4, Step 17: outreach records and linking contacts
- What: Outreach model (one record per contact and campaign, unique index); link, list and unlink API; archived, Do Not Contact and unknown contacts are skipped and reported; deleting a contact or a campaign deletes its outreach records; `jobId` added to campaigns (it was in the spec and missed in Step 16)
- Files: server/src/{models/{Outreach,Campaign}.js,validators/{outreach,campaign}.validator.js,services/{outreach,campaign,contact}.service.js,controllers/outreach.controller.js,routes/campaign.routes.js}, tests/{outreach,campaign,suppression}.test.js
- Issue met: a Postman GET request had an invalid JSON body and returned 400 "Invalid request"; fixed by clearing the body (GET and DELETE need none)
- Tests: user reported all tests passed and the Postman checks worked
- Commit: not recorded

## 2026-12-12, Phase 4, Step 18: campaigns screen
- What: Campaigns page (status filter, pages), create and edit form with a resume picker, delete with a warning, Campaigns link in the navigation
- Files: client/src/{api/campaigns.js,lib/campaignOptions.js,components/{CampaignForm,Layout}.jsx,pages/CampaignsPage.jsx,App.jsx}
- Design note: the form keeps Save disabled until the resume list has loaded, because saving replaces the whole campaign and could wipe the chosen resume
- Tests: user reported everything works (browser checks, lint, build)
- Commit: not recorded

## 2026-12-13, Phase 4, Step 19: campaign page with the contact picker (Phase 4 complete)
- What: `/campaigns/:id` page; "Add people" picker (active contacts only, Do Not Contact people disabled, search, pages of 10, selection kept across pages, up to 100 at a time); report of added, already linked and skipped with reasons; remove while the stage is New; completed campaign cannot take new people
- Files: client/src/{api/{campaigns,outreach}.js,lib/campaignOptions.js,components/{ContactPicker,CampaignPeople}.jsx,pages/{CampaignPage,CampaignsPage}.jsx,App.jsx}
- Tests: user reported everything worked
- Commit: not recorded

## 2026-12-13, Phase 5, Step 20: Groq setup
- What: `GROQ_API_KEY` (optional) and `GROQ_MODEL` (default `openai/gpt-oss-120b`) settings; Groq client with strict JSON-schema answers, retries only for 429, 5xx and network errors, no prompt or key in logs; `npm run ai:check`
- Files: server/{src/config/env.js,src/services/groq.service.js,scripts/check-groq.mjs,tests/groq.test.js,.env.example,package.json}
- Tests: user reported the step done and committed (the `ai:check` output was not pasted into the chat)
- Commit: not recorded

## 2026-12-13, Phase 5, Step 21: AI drafts
- What: `Draft` model (a new version for every generated or edited text); fact list built from the profile, contact and campaign (no email address; notes and job description marked untrusted and sent as JSON data); AI answer checked with Zod, cited fact ids verified, warnings for placeholders, unknown links and email addresses; write and list drafts API; drafts deleted with their contact or campaign; per-user limit of 30 drafts per 15 minutes
- Files: server/{src/models/Draft.js,src/validators/aiDraft.validator.js,src/services/{draftPrompt,draft,groq,campaign,contact}.service.js,src/controllers/draft.controller.js,src/routes/campaign.routes.js,src/middleware/rateLimit.js,tests/{setup,draftPrompt,draft}.test.js}
- Issue met: the outreach ID belonged to another campaign (404 Outreach not found); fixed by linking the contact to the right campaign. The campaign's company field held a web address, so it was corrected
- Tests: user reported the step done and pushed (the draft text was not pasted into the chat)
- Commit: not recorded

## 2026-12-14, Phase 5, Step 22: draft review and approval API
- What: edit a draft (saves a new `user` version), statuses drafted -> under-review -> approved and approved -> under-review (withdraw), each as one atomic update from the expected status; approval fingerprint (SHA-256 of recipient, subject, text, resume); placeholder text can never be approved; warnings and unsupported claims need `acknowledgeWarnings: true`; Do Not Contact and archived contacts block approval; stage moves drafted <-> approved
- Files: server/{src/models/Draft.js,src/utils/approvalHash.js,src/validators/{aiDraft,draft}.validator.js,src/services/{draft,draftReview}.service.js,src/controllers/draft.controller.js,src/routes/campaign.routes.js,tests/draftReview.test.js}
- Issue met: `npm test` showed 16 failures (404 on the new routes) because `campaign.routes.js` was still the Step 21 version; after replacing it the step worked
- Tests: user reported the step done and pushed (Postman output was not pasted into the chat)
- Commit: not recorded

## 2026-12-14, Phase 5, Step 23: draft review screen (Phase 5 complete)
- What: page `/campaigns/:id/people/:outreachId` to write a draft with the AI, read it (facts used, warnings), edit as a new version, start review, approve (warnings need a ticked box; placeholder text blocks approval), withdraw approval, see older versions; link per person on the campaign page. The drafts list now also returns `person` (name, role, stage, Do Not Contact flag; no email or notes)
- Files: server/{src/services/draft.service.js,src/controllers/draft.controller.js,tests/draftPerson.test.js}; client/src/{api/drafts.js,lib/draftOptions.js,components/{DraftView,DraftEditor,ApprovePanel,DraftVersions,CampaignPeople}.jsx,pages/DraftPage.jsx,App.jsx}
- Tests: user reported everything works
- Commit: not recorded

## 2026-12-14, Phase 6, Step 24: connect Gmail
- What: Google OAuth with `openid email gmail.send` only; `state` in a private cookie; refresh token encrypted (AES-256-GCM) in `GmailAccount`; Gmail page to connect, check and disconnect; nothing is sent
- Files: server/{src/config/env.js,src/utils/tokenCrypto.js,src/models/GmailAccount.js,src/services/{google,gmail}.service.js,src/controllers/gmail.controller.js,src/routes/gmail.routes.js,src/middleware/rateLimit.js,src/app.js,tests/{setup,tokenCrypto,google,gmail}.test.js}; client/src/{api/gmail.js,pages/GmailPage.jsx,components/Layout.jsx,App.jsx}
- Tests: user reported the step done, verified and pushed (output was not pasted into the chat)
- Commit: not recorded

## 2026-12-15, Phase 6, Step 25: send one approved email by hand
- What: `Message` model (one row per person, unique index; created before Gmail is called); `send-preview` and `send` endpoints; MIME with the resume attached (nodemailer MailComposer); Gmail `messages.send` with outcomes sent / rejected / unknown; draft status and stage set to `sent`; send panel on the draft page with a separate confirmation; Message rows deleted with their contact or campaign
- Files: server/{package.json,src/models/Message.js,src/services/{google,mime,send,campaign,contact}.service.js,src/controllers/send.controller.js,src/validators/send.validator.js,src/routes/campaign.routes.js,src/middleware/rateLimit.js,tests/{setup,send,google}.test.js}; client/src/{api/send.js,components/SendPanel.jsx,pages/DraftPage.jsx}
- Checked by Claude (fake Google, fake Gmail and in-memory database only; never the real Google or Atlas): server 18 suites, 273 tests; six deliberate breaks of the code (unknown treated as failed, approval check removed, timeout treated as refused, 5xx treated as refused, Gmail called before the slot is taken, confirm not required) each made tests fail; real Mongoose cast and validation of the Message create and update shapes; client lint and build; real-browser run of the whole flow incl. phone width. Not run by Claude against real Gmail
- Tests: user reported the step done and pushed (output was not pasted into the chat)
- Commit: not recorded

## 2026-12-15, Phase 6, Step 26: resolve unknown sends (Phase 6 complete)
- What: `GET .../delivery` (what happened to the person's email; also repairs draft and stage after a send) and `POST .../delivery/resolve` (the user checked the Gmail Sent folder and says `sent` or `not-sent`, with `confirm: true`; a record in `sending` can only be resolved after 5 minutes); the draft page freezes the draft while a send is `sending`, `unknown` or `sent` and shows a Sent-folder panel; the send panel's earlier-try text no longer says "Gmail said"
- Files: server/{src/services/{delivery,send}.service.js,src/controllers/delivery.controller.js,src/validators/delivery.validator.js,src/routes/campaign.routes.js,tests/delivery.test.js}; client/src/{api/delivery.js,components/{DeliveryPanel,SendPanel}.jsx,pages/DraftPage.jsx}
- Checked by Claude (fake Google, fake Gmail and in-memory database only): server 19 suites, 300 tests; six deliberate breaks of the code each made tests fail; real Mongoose cast of the new update shapes; client lint and build; real-browser runs of the Step 23, 24, 25 and 26 flows
- Issue met: 15 suites failed with `Identifier 'syncAfterSend' has already been declared` because an import line was pasted into `delivery.service.js` as well; removing it fixed it
- Tests: user reported the step done and all 300 tests passing (2026-12-16); the Sent-folder test outcome was not described in the chat
- Commit: not recorded

## 2026-12-16, Phase 7, Step 27: queue foundation
- What: optional `REDIS_URL`; BullMQ queue `outreach` (prefix `reachflow`, `attempts: 1`, bounded job history); separate worker program (`npm run worker`) that only answers a `ping` job; `GET /api/queue`, `POST /api/queue/ping`, `GET /api/queue/ping/:jobId`; `npm run queue:check`; queue closed on server shutdown. Nothing is sent
- Files: server/{package.json,src/config/{env,redis}.js,src/queues/{outreachQueue,processors}.js,src/services/queue.service.js,src/controllers/queue.controller.js,src/routes/queue.routes.js,src/middleware/rateLimit.js,src/app.js,src/server.js,src/worker.js,scripts/check-queue.mjs,tests/{queue,queueOff,queueConfig}.test.js}
- Checked by Claude: server 22 suites, 342 tests; ten deliberate breaks (retries on, offline queue on, add without waiting for ready, no owner check, no id check, no login, eviction always fine, unknown job skipped, address in logs, failure text leaked) each made tests fail (one test was first too weak and was fixed); real Redis 7.0.15: check script, API plus worker, ping waiting then completed, other user gets 404, Redis killed (status and ping fail at once, worker logs once) and restarted (both recover). BullMQ 6.7.14 and ioredis 6.2.0. Not tested against Memurai, Upstash, Redis Cloud or Render
- Tests: user reported "everything worked" (2026-12-16); `npm test`, `queue:check` and Postman output were not pasted into the chat
- Commit: not recorded

## 2026-12-17, Phase 7, Step 28: schedule one approved email (verified 2026-12-20)
- What: `Schedule` model (one row per person, reused); `GET`, `POST` (with `sendAt` and `confirm: true`) and `DELETE` schedule routes; a delayed `send` job carrying only two ids; the worker claims the schedule, re-checks everything with the same code as Send and sends; results `sent`, `refused`, `unknown`, `blocked` or `missed` (over an hour late); non-sent results hand the draft back to `approved`; nothing is retried; `reconcileSchedules` rebuilds lost jobs and settles stuck schedules (worker start and every 5 minutes); the worker now connects to MongoDB; `send.service.js` split into reusable parts; schedules deleted with their contact or campaign; `syncAfterSend` and the delivery repair accept `scheduled`
- Files: server/{src/models/Schedule.js,src/queues/{jobNames,processors}.js,src/services/{schedule,queue,send,delivery,campaign,contact}.service.js,src/validators/schedule.validator.js,src/controllers/schedule.controller.js,src/routes/campaign.routes.js,src/worker.js,tests/{schedule,setup,delivery,queueConfig,queue}.test.js}
- Checked by Claude (fake Google, Gmail and MongoDB; real Redis 7.0.15; never real Gmail, Atlas or Memurai): server 23 suites, 418 tests; 18 deliberate breaks of the code (claim without status or runId, no queue check first, no late limit, no problems check, no 7-day or 2-minute limit, cancel not handing the draft back, cancel while running, failed send keeps draft frozen, abandon not reverting, finished job not replaced, early reminder sends, stuck schedule never settled, scheduled send skipping checks or scheduled mode, email in the job, job id not from runId) each made tests fail; real Mongoose casts of every new update shape; a real-Redis run: delayed job fires and sends once, a cancelled schedule with its job left in Redis sends nothing, queue wiped with FLUSHALL then rebuilt and sent once, two workers send once
- Tests: user reported "all 418 tests passed of npm test everything done" (2026-12-20); the Postman and Gmail output was not pasted
- Commit: not recorded

## 2026-12-20, Phase 7, Step 29: scheduling screen (verified 2026-12-20)
- What: a Schedule panel on the draft page. Choose a date and time (own time zone, sent as an ISO time with offset), refused in the page if under 2 minutes or over 7 days away, two-click confirm, then the waiting state with the time and a Cancel button; running, missed, cancelled, refused and blocked results are explained; history list; problems from the server (409) are listed. The Send panel stays for "send now". No server change.
- Files: client/src/{api/schedule.js,components/SchedulePanel.jsx,lib/scheduleTime.js,pages/DraftPage.jsx}
- Checked by Claude (in-memory stand-in server, real Redis 7.0.15, headless Chromium; never real Gmail, Atlas or the real worker): lint and build clean; 28 browser checks (bad times refused with no request, confirm and cancel, one row saved for the exact local time, Gmail not called, draft locked, reload keeps state, cancel, schedule again reuses the row, missed and running and refused shown, stale cancel shows the server message, send now still works once, Do Not Contact refused, no sideways scroll at 375 px); the four older browser scripts re-run with the same results (37, 23, 37, 28). Two real bugs were found and fixed on the way (a constant used before its declaration, and two panels sharing one React key, which drew the Send panel twice).
- Tests: user reported "everything worked" (2026-12-20); output not pasted
- Commit: not recorded

## 2026-12-21, Phase 7, Step 30: opt-out line in every email (verified 2026-12-21)
- What: `withOptOut(body)` adds a blank line, `--` and one sentence at the end of every email, at send time only. The send preview returns the exact text, and the Send panel shows it. The draft, the approval and its fingerprint are unchanged. No one-click unsubscribe header (see D-055).
- Files: server/{src/utils/optOut.js,src/services/send.service.js,tests/send.test.js}, client/src/components/{SendPanel,SchedulePanel}.jsx
- Checked by Claude (fakes for Google, Gmail and MongoDB): server 23 suites, 423 tests; two deliberate breaks (line left out of the real email; line left out of the preview) each failed tests; browser runs: send 38 checks (including the email reaching Gmail with the line), schedule 28 checks.
- Tests: user reported "everything worked, all test cases passed" (2026-12-21); output not pasted
- Commit: not recorded

## 2026-12-22, Phase 7, Step 31: sending hours and daily limit (verified 2026-12-23)
- What: per-user settings (time zone, days, from and until time, emails per day). `GET/PUT /api/settings/sending`. The checks are added to `loadSendContext`, so the send preview, Send now, scheduling and the worker all use the same rules (D-057, D-058). A Sending page on the client; the schedule panel links to it.
- Files: see NEXT_STEPS.md (server 6 new, 4 replaced, 5 test files; client 3 new, 3 replaced)
- Checked by Claude (fakes for Google, Gmail and MongoDB; real Redis only for browser runs): server 25 suites, 499 tests; six deliberate breaks (end time inclusive, limit off by one, hours not enforced when scheduling, own schedule counted, hours never checked, sending/unknown not counted) each failed tests; browser: settings 22 checks, schedule 28, send 38, drafts 37, gmail 23, resolve 28. Day maths checked on days with 23 and 25 hours.
- Tests: user reported "everything worked" (2026-12-23); output not pasted
- Commit: not recorded

## 2026-12-23, Phase 7, Step 32: gap between emails and the Scheduled page (verified 2026-12-23)
- What: `minGapMinutes` in the sending settings (D-059), checked inside `loadSendContext` for scheduling, Send now and the worker; `GET /api/schedules` and a Scheduled page listing upcoming and recent emails with today's count (D-060).
- Files: see NEXT_STEPS.md (server 4 new, 9 replaced; client 2 new, 5 replaced)
- Checked by Claude (fakes for Google, Gmail and MongoDB; real Redis only for browser runs): server 26 suites, 518 tests; seven deliberate breaks (gap never checked, no worker slack, schedules ignored, own message counted, one-sided window, overview reading another user's contacts or schedules) each failed tests; browser: settings 33 checks (including the gap and the Scheduled page), schedule 28, send 38, drafts 37, gmail 23, resolve 28. One browser check was flaky once (it did not wait) and was fixed.
- Tests: user reported "done" (2026-12-23); output not pasted
- Commit: not recorded

## 2026-12-23, Phase 8, Step 33: header-only Gmail read permission and a manual reply check (verified 2026-12-24)
- What: the Gmail connection now also asks for `gmail.metadata` (labels and headers, never the text; Google lists it as restricted, D-061). `canRead` in the public account. New `Reply` record (D-062). `POST .../replies/check` asks Gmail for ONE saved thread (`threads.get`, `format=metadata`, a short header list, no Subject) and stores what came back as `reply`, `auto-reply` or `bounce`; `GET .../replies` lists them. It changes nothing else (no stage, no follow-up, no Do Not Contact; D-063). A Replies panel on the person's page after the email is sent. Existing connections must disconnect and connect again.
- Files: server/{src/services/{google,gmail,reply,contact,campaign}.service.js,src/models/Reply.js,src/utils/replyClassify.js,src/controllers/reply.controller.js,src/routes/campaign.routes.js,tests/{setup,google,gmail,reply,replyClassify}.test.js}, client/src/{api/replies.js,components/{RepliesPanel,DeliveryPanel}.jsx,pages/{DraftPage,GmailPage}.jsx}
- Checked by Claude (fakes for Google, Gmail and MongoDB; real Redis only for browser runs): server 28 suites, 542 tests; seven deliberate breaks (own email counted as a reply, drafts counted, read permission not required, thread id not required, scope not requested, thread-not-found not handled, duplicates counted) each failed tests; browser: replies 20 checks, settings 33, schedule 28, send 38, drafts 37, gmail 23, resolve 28.
- Tests: user reported "everything worked" (2026-12-24); output not pasted
- Commit: not recorded

## 2026-12-24, Phase 8, Step 34: the worker looks for replies by itself (issued, awaiting results)
- What: `pollReplies` (`services/replyPoll.service.js`), run by a 10-minute timer in `worker.js` (first run one minute after start, never two at once). It takes only sent first emails with a saved thread id, sent within 30 days, from accounts that are connected and can read, whose person is still at stage `sent` and has no real reply or bounce; each thread at most every 30 minutes, at most 30 Gmail calls per run, a short pause between calls. A thread is claimed with one conditional update on `Message.replyCheckedAt` before Gmail is asked. After Gmail refuses or fails for one user the rest of that user's threads wait for the next run. It saves `Reply` rows only (D-063, D-064). The button shares the same `recordThread` code and also records the check time. The Replies panel shows "Last checked".
- Files: server/{src/worker.js,src/services/{reply,replyPoll}.service.js,src/models/Message.js,tests/{reply,replyPoll}.test.js}, client/src/{api/replies.js,components/RepliesPanel.jsx}
- Checked by Claude (fakes for Google, Gmail and MongoDB): server 29 suites, 553 tests; seven deliberate breaks (read permission not required, call cap removed, bounces not ending the watch, failing user not set aside, claim ignored, stage not checked, button not recording the time) each failed tests; browser: replies 22 checks, gmail 23, send 38. The worker timer itself was not run.
- Tests: awaiting the user
- Commit: not recorded
