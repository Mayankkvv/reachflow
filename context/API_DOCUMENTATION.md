# API documentation

## Implemented (awaiting verification)
### GET /
- Purpose: confirm the server runs. Auth: none. Parameters/body: none.
- 200: `{ "success": true, "message": "ReachFlow API is running" }`
- Unknown route 404: `{ "success": false, "message": "Route not found" }`
- Malformed JSON body 400: `{ "success": false, "message": "Invalid request" }`
- File: `server/src/app.js`

## Response format
`{ success, message?, data? }`

## Planned (do not exist)
/api/health, /api/auth, /api/profile, /api/resumes, /api/contacts, /api/campaigns, /api/outreach, /api/drafts, /api/gmail, /api/followups, /api/analytics
