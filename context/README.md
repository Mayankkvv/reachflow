# ReachFlow context folder

ReachFlow is an AI-powered referral and outreach CRM for job seekers. This folder lets a new chat resume work without re-explaining the project.

## Read first (every new session)
1. README.md (this file)
2. HANDOFF.md
3. CURRENT_STATUS.md
4. NEXT_STEPS.md
5. KNOWN_ISSUES.md

Then read by task: backend → ARCHITECTURE, DATABASE_SCHEMA, API_DOCUMENTATION. AI → PROJECT_CONTEXT, ARCHITECTURE. Gmail → ARCHITECTURE, DECISIONS, SETUP_GUIDE. UI → ARCHITECTURE and the client code.

Then tell the user: where we stopped, what is done, the next task, and blockers. Continue from the next incomplete task. If code and docs disagree, the code is the truth about what exists.

If these files are not available, say so and ask for them. Do not assume their content.

## Files
| File | Contains |
|---|---|
| PROJECT_CONTEXT.md | Full specification (permanent reference) |
| CURRENT_STATUS.md | What actually works now |
| ARCHITECTURE.md | Current and planned architecture |
| DATABASE_SCHEMA.md | Collections, fields, indexes |
| API_DOCUMENTATION.md | Implemented and planned APIs |
| DECISIONS.md | Decision records |
| PROGRESS_LOG.md | Verified milestones, append only |
| KNOWN_ISSUES.md | Open problems and limitations |
| NEXT_STEPS.md | Immediate task and roadmap |
| SETUP_GUIDE.md | How to run locally |
| HANDOFF.md | Short summary for switching chats |

## Update rules
- Update after a feature is verified, in the same Git milestone as the code.
- Model changed → DATABASE_SCHEMA. API changed → API_DOCUMENTATION. Architecture changed → ARCHITECTURE + DECISIONS. Problem found → KNOWN_ISSUES.
- Milestone done → CURRENT_STATUS, PROGRESS_LOG, NEXT_STEPS, HANDOFF.
- Never mark unverified work as complete. Never erase history. No secrets in this folder.
