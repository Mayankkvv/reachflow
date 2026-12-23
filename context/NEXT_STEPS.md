# Next steps

- **Phase:** 7, Queue. **Current step:** 31, sending hours and daily limit (issued, awaiting results). Sending tests can send a real email to the user's own second address.
- **Exact next task:** user copies the Step 31 files, runs `npm test` in `server/` (expect 25 suites, 499 tests) and `npm run lint` and `npm run build` in `client/`, opens Sending settings, saves hours and a limit, then tries to schedule outside the hours (refused), inside them (accepted), and sends until the daily limit stops the next email.
- **Prerequisites:** Step 30 committed (user reported it working on 2026-12-21).
- **Files:** server/{src/utils/sendWindow.js,src/models/SendSettings.js,src/validators/sendSettings.validator.js,src/services/sendSettings.service.js,src/controllers/sendSettings.controller.js,src/routes/sendSettings.routes.js,src/app.js,src/services/{send,schedule}.service.js,tests/{setup,send,schedule,sendWindow,sendSettings}.test.js}, client/src/{api/sendSettings.js,lib/sendSettingsForm.js,pages/SendSettingsPage.jsx,App.jsx,components/{Layout,SchedulePanel}.jsx}
- **Expected:** defaults are Monday to Friday 09:00 to 18:00, 20 a day, nothing saved until Save. Scheduling outside the hours gives a 409 naming the hours. The worker blocks an email that is due outside the hours or when the day is full, and hands the draft back as approved. "Send now" ignores the hours but obeys the daily limit.

## Before Step 32
Decide whether to confirm D-047 (production Redis) in Phase 11.

## Next steps (plan)
- 29 (done): scheduling screen on the draft page
- 30 (done): opt-out line in every email (D-055)
- 31 (current): sending hours and a daily limit. A due email outside the hours is blocked and handed back, not delayed (D-057)
- 32: delays between sends and a campaign view of everything scheduled

## Later phases
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, production Redis and worker hosting (D-047, KI-043), deployment, documentation
