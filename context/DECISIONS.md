# Decisions (dated 2026-12-10 unless noted)

Status "Accepted" = agreed plan. Items marked "Proposed" await the user's agreement.

| ID | Problem | Options | Decision and reason | Consequence | Status |
|---|---|---|---|---|---|
| D-001 | Structure | microservices / monolith | Modular monolith, separate worker process; simple to run and learn | Shared codebase | Accepted |
| D-002 | Module system | CommonJS / ESM | ESM, same syntax as React | Jest needs an experimental flag (KI-004) | Accepted |
| D-003 | App login token | localStorage / httpOnly cookie | Cookie, same origin via proxy and rewrite; scripts cannot read it | Needs CSRF protection | Accepted (user, 2026-12-10) |
| D-004 | Resume storage | local disk / cloud storage / MongoDB | Resume collection in MongoDB; Render disk is ephemeral | 2 MB per file, 5 per user | Accepted (2026-12-11, built and verified) |
| D-005 | Gmail read scope | gmail.readonly / gmail.metadata | metadata: headers only, enough to detect replies | No reply bodies; no `q` search; still a restricted scope | Proposed |
| D-006 | Duplicate sends | rely on queue retries / send state machine | State machine in MongoDB; unknown results are never auto-retried | Some sends need user review | Proposed |
| D-007 | Approval | boolean flag / content hash | Hash of recipient, subject, body, resume; edits invalidate | Worker re-checks | Proposed |
| D-008 | FollowUp approval | own state / Draft only | Approval lives only on Draft | One source of truth | Proposed |
| D-009 | Delete vs Do Not Contact | delete all / keep hash | Keep a keyed hash (HMAC-SHA256 with SUPPRESSION_KEY) of suppressed emails after contact deletion; the delete prompt tells the user | Losing the key loses the list | Accepted (2026-12-12, built in Step 14) |
| D-010 | Safety timing | as in roadmap / earlier | Suppression list in Phase 3; send state machine in Phase 6 | Phases slightly larger | Accepted (2026-12-12, Step 14 follows it) |
| D-011 | Reply detection | polling / push | Polling first; simpler to debug | Delay between checks | Accepted |
| D-012 | Password storage | bcrypt / scrypt / Argon2id | Argon2id, 15-128 characters, no symbol rules (OWASP, no MFA) | Native package with prebuilt binary | Accepted |
| D-013 | Tests and database | real test DB / stubbed model calls | Stub model calls; fast, no setup | Indexes checked manually; add real-DB tests later | Accepted |
| D-014 | Forged requests | CSRF token / custom header + Fetch Metadata | Header checks plus SameSite=Lax; no token state | Every client must send the header | Accepted |
| D-015 | Revoking sessions | stateless JWT / token version | tokenVersion on User, 1-day tokens | One DB read per request; logout ends all devices | Accepted |
| D-016 | Where the master profile lives | own collection / inside User | Embedded in User, replaced as a whole by PUT; one owner, bounded size | Excluded from queries unless selected | Accepted |
| D-017 | Contact status (not defined in the spec) | pipeline stages / active or archived | `active` or `archived`; pipeline stages belong to Outreach, opt-outs to the suppression list (2026-12-11) | Contact stays simple | Proposed |
| D-018 | Where the suppression key comes from | derive from JWT_SECRET / separate env var | Separate `SUPPRESSION_KEY`, must differ from JWT_SECRET (2026-12-12) | One more secret to keep | Accepted (2026-12-12, built and verified) |
| D-019 | Un-blocking | never allow / owner can undo | The owner may allow a contact again (confirm prompt) or remove an email by API; the block itself is not time-limited (2026-12-12) | A user could undo an opt-out by mistake | Accepted (2026-12-12, built and verified) |
| D-020 | Campaign status values (not defined in the spec) | free text / fixed list | `active`, `paused`, `completed`; pausing is how a user stops a campaign without deleting it (2026-12-12) | Later phases must not send for a paused or completed campaign | Accepted (2026-12-12, built and verified in Step 16) |
| D-021 | Deleting a resume used by a campaign | delete anyway / clear the link / refuse | Refuse with 409 and say how many campaigns use it, so a campaign never points at a missing resume (2026-12-12) | User must change or delete those campaigns first | Accepted (2026-12-12, built and verified in Step 16) |
| D-022 | Outreach stages | invent our own / follow the spec's pipeline | The spec's statuses plus `new` for "linked, nothing done yet"; only `new` is used until Phase 5 (2026-12-12) | Later phases set the other stages | Accepted (2026-12-12, built and verified in Step 17) |
| D-023 | Removing a contact from a campaign | always allow / only before any activity | Allowed only while the stage is `new`; later records hold drafts and messages and must not vanish by accident (2026-12-12) | Deleting the contact or the whole campaign is still possible | Accepted (2026-12-12, built and verified in Step 17) |
| D-024 | Groq model | Llama 3.x / gpt-oss | `openai/gpt-oss-120b` by default, changeable with `GROQ_MODEL` (`openai/gpt-oss-20b` is the cheaper option). The Llama 3.1 8B and 3.3 70B models were shut down on 2026-08-16 (Groq deprecations page). Strict JSON-schema output works on gpt-oss (2026-12-13) | Model names change: re-check the docs when the AI stops answering | Proposed (to be accepted when Step 20 is verified) |
| D-025 | Data sent to the AI | everything / minimum | Only what a draft needs: no email addresses, no resume file; contact notes and the job description go in the user message as data, instructions stay in the system message (2026-12-13) | Drafts cannot quote data that was not sent | Proposed |
| D-026 | AI library | official SDK / plain `fetch` | Plain `fetch` with a timeout and a small retry loop; no new dependency, and one endpoint is all that is needed (2026-12-13) | We maintain the retry code | Proposed |
