# Next steps

- **Phase:** 6, Gmail. **Current step:** 25, send ONE approved email by hand (issued, awaiting results).
- **Exact next task:** user runs `npm install nodemailer@^10.6.7` in `server/`, replaces the listed files, runs `npm test` (expect 18 suites, 273 tests), then sends ONE email to their own second address from the draft page (Gmail connected first) and shares results.
- **Prerequisites:** Step 24 committed (done); Gmail connected on the Gmail page; a second email address the user owns; one contact with that address, a campaign with a resume, one approved draft.
- **Files:** server/{package.json,src/models/Message.js,src/services/{google,mime,send,campaign,contact}.service.js,src/controllers/send.controller.js,src/validators/send.validator.js,src/routes/campaign.routes.js,src/middleware/rateLimit.js,tests/{setup,send,google}.test.js}; client/src/{api/send.js,components/SendPanel.jsx,pages/DraftPage.jsx}
- **Expected:** the mail arrives in the second address with the resume attached; the draft page says "This email was sent"; the person's stage is Sent; one `messages` document with status `sent`, events `sending, sent`; sending again is refused.

## Rest of Phase 6 (plan, not final)
26. Resolve `unknown` and stale `sending` rows (look in the Sent folder, mark sent or allow a retry), sent-mail view, repair of draft/stage after a send, explain blocked states on the page.

## Later phases
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation. Decide the opt-out sentence first (D-041)
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
