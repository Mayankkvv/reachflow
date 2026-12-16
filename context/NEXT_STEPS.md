# Next steps

- **Phase:** 6, Gmail. **Current step:** 26, resolve unknown sends (issued, awaiting results). Phase 6 is complete once it is verified.
- **Exact next task:** user replaces the listed files and runs `npm test` (expect 19 suites, 300 tests). To see the Sent-folder panel with a real unclear result, the user temporarily sets `SEND_TIMEOUT_MS` to 1 in `google.service.js`, sends to a second test contact (their own address), checks the Sent folder, answers in the panel, then restores 30_000 (recipe in the Step 26 message).
- **Prerequisites:** Step 25 committed (done: user reported it pushed).
- **Files:** server/{src/services/{delivery,send}.service.js,src/controllers/delivery.controller.js,src/validators/delivery.validator.js,src/routes/campaign.routes.js,tests/delivery.test.js}; client/src/{api/delivery.js,components/{DeliveryPanel,SendPanel}.jsx,pages/DraftPage.jsx}
- **Expected:** a person whose send was unclear shows the Sent-folder panel; "sent" settles it (stage Sent), "not sent" re-opens the draft; the message record keeps events with a note from the user.

## Before Phase 7
Decide D-041 (opt-out sentence) and re-read Gmail's current sender requirements for volume.

## Later phases
7. Queue: Redis, BullMQ, scheduling, windows, daily limits, delays, retries, reconciliation (a queued job must use the same claim-before-send and unknown-outcome rules)
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
