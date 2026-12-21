# Current status (2026-12-21)

Legend: Implemented / Verified / Partial / Not implemented / Blocked

- **Phase:** 7, Queue (Phase 6, Gmail, is complete; Phases 1 to 5 are complete)
- **Completed and verified:** Steps 1–29 (the scheduling screen was reported working on 2026-12-20: "everything worked"); Steps 1–28 (Phases 1 to 6, the queue foundation and scheduled sending of Phase 7; the user reported Step 27 working on 2026-12-16 and Step 28 on 2026-12-20: "all 418 tests passed of npm test everything done")
- **Under development:** Step 30 (opt-out line added to every email, D-041). Server: `utils/optOut.js`, used by the send preview and the real send. Client: the Send panel shows the exact text. Instructions issued, awaiting results. Claude checked it with 423 server tests (23 suites), 2 deliberate breaks, and browser runs (send 38 checks, schedule 28 checks); never with real Gmail.
- **Not started:** send windows (now Step 31) and daily limits (rest of Phase 7); Phases 8–11

| Area | Status |
|---|---|
| Frontend | Verified: status, register, login, logout, dashboard placeholder, profile, resumes, contacts (with CSV import and Do Not Contact controls), campaigns (list, form with resume picker, delete, campaign page with contact picker) |
| Backend | Verified: health, auth, CSRF check, profile, resume upload/list/download/delete, contacts CRUD with search and pages, CSV import with preview; client import screen, Do Not Contact API, campaigns CRUD with resume ownership check, Outreach linking (link, list, unlink), AI drafts (write and list versions), draft review and approval (edit as a new version, under review, approved, withdraw; the list also returns who the drafts are for), draft review screen |
| API integrations (Groq, Gmail, Telegram) | Groq client and draft writing verified by the user (Steps 20 and 21); Gmail connection verified (Step 24); Gmail sending verified (Step 25); Telegram not implemented |
| Database | Verified: Atlas; `users`, `resumes`, `contacts`, `suppressions`, `campaigns` and `outreach` collections |
| Redis and worker | Queue foundation and ping worker verified (Step 27). Scheduled sending and queue rebuild verified (Step 28) |
| Gmail integration | Connection (Step 24) and sending one email by hand (Step 25) verified by the user; resolving unknown sends (Step 26) verified by the user |
| Deployment | Not deployed |
