# Next steps

- **Phase:** 7, Queue. **Current step:** 32, gap between emails and the Scheduled page (issued, awaiting results). Last step of Phase 7. Sending tests can send a real email to the user's own second address.
- **Exact next task:** user copies the Step 32 files, runs `npm test` in `server/` (expect 26 suites, 518 tests) and `npm run lint` and `npm run build` in `client/`, opens Sending (a new field, minutes between emails, default 5), schedules two people less than the gap apart (second refused), exactly the gap apart (accepted), and opens Scheduled to see both.
- **Prerequisites:** Step 31 committed (user reported it working on 2026-12-23).
- **Files:** server/{src/app.js,src/utils/sendWindow.js,src/models/SendSettings.js,src/validators/sendSettings.validator.js,src/services/{sendSettings,send,overview}.service.js,src/controllers/overview.controller.js,src/routes/overview.routes.js,tests/{setup,send,schedule,sendSettings,overview}.test.js}, client/src/{App.jsx,api/schedules.js,pages/{ScheduledPage,SendSettingsPage}.jsx,lib/sendSettingsForm.js,components/{Layout,SchedulePanel}.jsx}
- **Expected:** a gap of N minutes means two emails less than N minutes apart are refused when scheduling (exactly N is fine); Send now is refused if another email went out less than N minutes ago; the worker allows a minute of lateness. A gap of 0 switches it off. Settings saved at Step 31 now read as a gap of 5 until saved again. The Scheduled page lists upcoming and recent emails with a link to each person and today's count.

## Before Step 32
Decide whether to confirm D-047 (production Redis) in Phase 11.

## Next steps (plan)
- 29 (done): scheduling screen on the draft page
- 30 (done): opt-out line in every email (D-055)
- 31 (done): sending hours and a daily limit. A due email outside the hours is blocked and handed back, not delayed (D-057)
- 32 (current): delays between sends and a campaign view of everything scheduled

## Later phases
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, production Redis and worker hosting (D-047, KI-043), deployment, documentation
