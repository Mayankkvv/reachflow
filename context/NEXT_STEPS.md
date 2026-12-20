# Next steps

- **Phase:** 7, Queue. **Current step:** 29, scheduling screen (client only; issued, awaiting results). Scheduling from the screen CAN make the worker send a real email later, to the user's own second address when testing.
- **Exact next task:** user copies the Step 29 files, runs `npm run build` and `npm run lint` in `client/`, starts `npm run dev` (server and client) and `npm run worker`, opens an approved draft, schedules it 3 minutes ahead, reloads, cancels, schedules again, waits, and checks the Gmail Sent folder.
- **Prerequisites:** Step 28 committed (done: user reported 418 tests passing). An approved draft, Gmail connected, Redis and the worker running.
- **Files:** client/src/{api/schedule.js,components/SchedulePanel.jsx,lib/scheduleTime.js,pages/DraftPage.jsx}
- **Expected:** a Schedule panel under the Send panel of an approved draft; times outside 2 minutes to 7 days are refused in the page; a two-click confirm; then the page shows the time and a Cancel button and the draft is locked; cancelling gives the draft back; at the time the worker sends once and the page shows the sent banner.

## Before Step 30 (sending window and daily limits)
Decide D-041 (opt-out sentence) and re-read Gmail's current sender requirements. Decide whether to confirm D-047 (production Redis) in Phase 11.

## Next steps (plan)
- 29 (current): scheduling screen on the draft page. A worker/queue status hint was left out on purpose (see KI-053)
- 30: sending windows (days and hours) and a daily limit, checked by the worker at send time; a due email outside the window waits for the next one
- 31: delays between sends and a campaign view of everything scheduled

## Later phases
8. Replies: polling, classification, status updates, cancel follow-ups. Needs a read permission (restricted scope), asked for later as an extra consent (D-032)
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, production Redis and worker hosting (D-047, KI-043), deployment, documentation
