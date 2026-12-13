# Next steps

- **Phase:** 5, AI drafts. **Current step:** 20, Groq setup.
- **Exact next task:** user runs Step 20 and shares the results, including the output of `npm run ai:check` (real connection check).
- **Prerequisites:** Step 19 committed; a Groq API key created at console.groq.com/keys and pasted only into `server/.env` (never into chat or the repo).
- **Files:** server/{src/config/env.js,src/services/groq.service.js,scripts/check-groq.mjs,tests/groq.test.js,.env.example,package.json}
- **Expected:** `npm test` passes; `npm run ai:check` prints the model, an answer, token usage and the remaining limits, then "OK". Without a key the app still starts.
- **Facts checked in the Groq docs (2026-12-12/13):** `llama-3.1-8b-instant` and `llama-3.3-70b-versatile` were shut down on 2026-08-16, so they must not be used. Production models are `openai/gpt-oss-120b` and `openai/gpt-oss-20b`. Strict structured outputs (`response_format` type `json_schema`, `strict: true`) work on the gpt-oss models. 429 answers carry `retry-after`. Free-plan limits are not listed in the docs; the user reads them at console.groq.com/settings/limits.

## Rest of Phase 5
21. Draft model, prompt builder (notes and job description treated as untrusted data), generate endpoint, Zod check of the AI answer, fact check against the user's real data
22. Draft review screen: Drafted, Under Review, Approved; editing invalidates approval; audit trail of generated and edited versions
Nothing is sent in Phase 5.

## Later phases
6. Gmail: OAuth, token encryption, send approved mail with resume, send state machine, history
7. Queue: Redis, BullMQ, scheduling, limits, windows, retries, reconciliation
8. Replies: polling, classification, status updates, cancel follow-ups
9. Follow-ups: rules, drafts, approval, stop conditions
10. Telegram, digest, pipeline, analytics
11. Full tests, security review, deployment, documentation
