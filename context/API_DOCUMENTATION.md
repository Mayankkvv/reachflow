# API documentation

## Implemented and verified
### GET /
- Purpose: confirm the server runs. Auth: none. Parameters/body: none.
- 200: `{ "success": true, "message": "ReachFlow API is running" }`
- Unknown route 404: `{ "success": false, "message": "Route not found" }`
- Malformed JSON body 400: `{ "success": false, "message": "Invalid request" }`
- File: `server/src/app.js`

### GET /api/health
- Purpose: report whether the API and database work. Auth: none. Parameters/body: none.
- 200: `{ "success": true, "data": { "status": "ok", "database": "connected", "uptimeSeconds": 12 } }`
- 503: same shape with `success: false`, `status: "degraded"`, `database: "disconnected"` (not yet confirmed by user)
- Files: `server/src/routes/health.routes.js`, `server/src/controllers/health.controller.js`

## Response format
`{ success, message?, data? }`

## Planned (do not exist)
/api/auth, /api/profile, /api/resumes, /api/contacts, /api/campaigns, /api/outreach, /api/drafts, /api/gmail, /api/followups, /api/analytics
