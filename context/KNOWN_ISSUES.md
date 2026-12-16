# Known issues and limitations

No code bugs recorded. These are design risks.

| ID | Description | Feature | Proposed resolution | Status |
|---|---|---|---|---|
| KI-001 | Google OAuth in "Testing" status expires refresh tokens after 7 days; Gmail read scopes are restricted and public release needs verification, possibly a security assessment | Gmail | Test users during development; document limit; decide publishing status in Phase 6 | Open |
| KI-002 | Gmail send has no idempotency key. Whether a custom header survives for reconciliation is untested | Sending | Test in Phase 6 | Open |
| KI-003 | Render free web services sleep after 15 idle minutes; free types exclude background workers | Deployment | Decide hosting in Phase 11 | Open |
| KI-004 | Jest with ES modules needs `--experimental-vm-modules` | Testing | Configured in Step 4; tests run | Resolved |
| KI-005 | BullMQ accesses Redis regularly even when idle (Upstash says so and recommends its Fixed plan from $10 a month); the Upstash free plan allows 500K commands a month, which an always-on worker is likely to use up. Redis has no official native Windows build (local use: Memurai Developer, D-046) | Queue | Production host decided in Phase 11 (D-047) | Open (facts checked 2026-12-16; not tested against Upstash) |
| KI-006 | Common or breached passwords are not blocked | Auth | Add a blocklist before deployment | Open |
| KI-007 | Rate limit is kept in memory; behind a host proxy Express needs `trust proxy` | Auth | Configure at deployment | Open |
| KI-008 | Registration reveals whether an email exists (409) | Auth | Accepted for now, rate limited | Open |
| KI-009 | Resume check only reads the `%PDF-` header; no malware scan | Resumes | Files are only returned to their owner as downloads; revisit before public release | Open |
| KI-010 | Two uploads at the same instant could exceed the 5-resume limit | Resumes | Accepted for now | Open |
| KI-011 | Do Not Contact matches the exact email only: `a+x@gmail.com` or dotted Gmail variants are different people to the list | Suppression | Accepted for now | Open |
| KI-012 | If SUPPRESSION_KEY is lost or changed, every Do Not Contact entry stops matching | Suppression | Keep the key in a safe place; never rotate it casually | Open |
| KI-013 | A deleted person can only be removed from the list through the API (`DELETE /api/suppressions`), not a screen | Suppression | Accepted for now | Open |
| KI-014 | An email added to the list between an import preview and the send could race in theory | Import and send | Phase 6 re-checks the list before every send | Open |
| KI-015 | A resume could be deleted at the same instant a campaign is created with it (check and delete are separate database calls) | Campaigns | Accepted for now; Phase 6 re-checks the resume exists before every send | Open |
| KI-016 | Two identical link requests at the same instant could hit the unique index and return a 500 for one of them | Outreach | Accepted for now; the data stays correct | Open |
| KI-017 | A contact who is linked to a campaign and later marked Do Not Contact stays linked; the list only flags them | Outreach | Phase 6 re-checks the list before every send; Phase 7 skips them | Open |
| KI-018 | Deleting a contact or campaign removes the parent first, then its outreach records, with no database transaction; a crash in between would leave unreachable outreach records | Outreach | Later phases must check that the campaign and contact still exist before acting | Open |
| KI-019 | The contact picker does not mark people who are already in the campaign; the result message says how many were already there | Campaign page | Accepted; the server never creates duplicates | Open |
| KI-020 | The delete prompt on the Contacts page does not mention that the person is also removed from campaigns | Contacts page | To fix the next time ContactsPage.jsx is changed | Open |
| KI-021 | If a draft is saved but the stage update to `drafted` then fails, the outreach stays `new` and could be removed from the campaign, leaving an unreachable draft | Drafts | Rare; a later cleanup job or a transaction (Phase 11) | Open |
| KI-022 | A contact deleted or blocked while the AI is writing still gets a draft saved (the cascade already ran) | Drafts | Phase 6 re-checks the contact and Do Not Contact list before any send | Open |
| KI-023 | The link and placeholder checks are best-effort (an unusual domain without a path is not detected); `unsupportedClaims` is the AI's own report and can be wrong | Drafts | The review step shows the facts used and warnings; the user approves every email | Open |
| KI-024 | Groq free-plan limits are not in the docs, and asking for a draft for many people can reach them | Drafts | Our own limit is 30 drafts per 15 minutes per user; read real limits at console.groq.com/settings/limits | Open |
| KI-025 | An older version row can still say `approved` after a newer version replaced it (rows are history, never rewritten) | Drafts | Phase 6 sends only the newest version, and only when its status and the outreach stage are `approved` and the fingerprint matches | Open |
| KI-026 | Approving or withdrawing updates the draft first and the outreach stage second, with no transaction; a crash in between leaves them out of step | Drafts | Phase 6 checks both before sending; a repair job can come in Phase 11 | Open |
| KI-027 | An approval goes stale when the contact's email or the campaign's resume changes; the status stays `approved` and only `approval.current` turns false | Drafts | Phase 6 recomputes the fingerprint before every send and refuses on a mismatch | Open |
| KI-028 | While the Google Cloud app is in Testing status, refresh tokens expire after 7 days (Google's docs), and only listed test users (up to 100) can connect. Tokens also end after 6 months unused, or if the Google password changes (Gmail scopes) | Gmail | The Gmail page shows "Needs reconnecting" and the user connects again. Options later: publish as an unverified production app (100-user cap, warning screen) | Open |
| KI-029 | Changing or losing `TOKEN_ENCRYPTION_KEY` makes every saved Gmail token unreadable; users must connect again. No key rotation yet | Gmail | Back the key up privately; reconnect marks accounts `needs-reconnect` instead of crashing | Open |
| KI-030 | Replies cannot be read with the send-only permission. Phase 8 needs a restricted read scope; an unverified app can use it only for test users, and the app cannot become widely public without Google's verification and a security assessment | Gmail | Keep the project a personal/portfolio tool for now (D-032) | Open |
| KI-031 | The Gmail account row is deleted only by Disconnect. There is no "delete my account" feature yet, so a deleted user would leave an orphan row | Gmail | Add the cascade when account deletion is built | Open |
| KI-032 | A send that stops after the row is created but before Gmail answers leaves the row in `sending` forever (a crash, a server restart). The person stays blocked on purpose, because the email may have gone out | Sending | Step 26 adds a way to resolve `sending` and `unknown` rows (check the Sent folder, then mark sent or allow a retry) | Resolved: Step 26 (verified by the user, 2026-12-16): after 5 minutes the user can resolve it |
| KI-033 | An `unknown` result has no screen or endpoint to resolve it yet | Sending | Step 26 | Resolved: Step 26 (verified by the user, 2026-12-16) |
| KI-034 | No opt-out sentence is added to emails; the approved text is sent exactly as approved (D-041) | Sending | Decide before bulk or scheduled sending (Phase 7) | Open |
| KI-035 | The resume is attached from the stored copy at send time; the approval fingerprint covers the resume id, not its bytes. Resumes cannot be edited in place today, so the id identifies the file | Sending | Revisit if resume editing is ever added | Open |
| KI-036 | After a send is blocked by `unknown`, the draft page still offers Edit and Withdraw approval. They do not allow a second send (the row blocks it), but the page does not explain that | Sending | Step 26 | Resolved: Step 26 (verified by the user, 2026-12-16) |
| KI-037 | Updating the draft and the outreach stage to `sent` after Gmail accepts the email is not transactional; if it fails, the `Message` row (status `sent`) is the proof and the page may still say Approved | Sending | Step 26 repair on page load | Resolved: Step 26 (verified by the user, 2026-12-16) |
| KI-038 | The 20 sends per 15 minutes limit is per user and held in server memory; it resets when the server restarts | Sending | Real limits come from the queue in Phase 7 | Open |
| KI-039 | An email the user marks as "sent" has no Gmail ids, so replies to it cannot be matched automatically in Phase 8 | Sending | Phase 8 may match by recipient and subject with the extra read permission; shown to the user when they confirm | Open |
| KI-040 | The user's answer in the Sent-folder check is trusted. Saying "not sent" when it was sent allows a duplicate email | Sending | Warning text on the confirmation; the event note records that the user said so | Accepted |
| KI-041 | If the server stops in the middle of a send, the person stays blocked for 5 minutes before the Sent-folder check is offered | Sending | By design (D-043) | Accepted |
| KI-042 | Memurai Developer is licensed for development and testing only, not production | Queue | Production Redis is a separate choice (D-047) | Accepted |
| KI-043 | Render free Key Value has no persistence (a restart wipes queued jobs); Render free services exclude background workers (KI-003), so the worker needs a plan or must run elsewhere | Deployment | Phase 11; jobs must be rebuildable from MongoDB (D-049) | Open |
| KI-044 | Rebuilding jobs from MongoDB after Redis loses data is not built yet; Step 27 only proves the queue and worker work | Queue | Phase 7, later steps | Open |
| KI-045 | If Redis is down, `GET /api/queue` still answers 200 with `connected: false` and a ping answers 503; there is no alert to the user yet | Queue | Telegram or on-screen status in Phase 10 | Accepted |
| KI-046 | Step 27 was tested by Claude against a real Redis 7.0.15 (sandbox) and fakes, not against Memurai, Upstash, Redis Cloud or Render | Queue | The user runs `npm run queue:check` on their own Redis | Open until the user reports |
