# Database schema

Atlas database `reachflow` is connected. ## Implemented

### users (`server/src/models/User.js`)
| Field | Type | Required | Rules |
|---|---|---|---|
| name | String | yes | trimmed, 2–80 |
| email | String | yes | trimmed, lowercase, max 254, **unique index** |
| passwordHash | String | yes | Argon2id; `select: false` |
| tokenVersion | Number | no | default 0; raised on logout |
| createdAt, updatedAt | Date | auto | timestamps |

| profile | Subdocument | no | `select: false`; see below |

`profile` (`models/profile.schema.js`, no `_id`s): fullName (required, 80), college, degree (120), graduationYear (1950–2100 or null), introduction (1000), skills [String 40] (max 50, de-duplicated), projects [name*, description, achievements (max 6 of 200), url] (max 10), experience [title*, organization*, type enum, startDate/endDate "YYYY-MM", description] (max 10), links {github, linkedin, portfolio}.

### resumes (`server/src/models/Resume.js`)
| Field | Type | Required | Rules |
|---|---|---|---|
| user | ObjectId -> users | yes | owner |
| fileName | String | yes | cleaned, ends in .pdf, max 104 |
| size | Number | yes | bytes, upload limit 2 MB |
| sha256 | String | yes | content fingerprint |
| data | Buffer | yes | the PDF; `select: false` |
| createdAt, updatedAt | Date | auto | timestamps |

Unique index: user + sha256.

### contacts (`server/src/models/Contact.js`)
| Field | Type | Required | Rules |
|---|---|---|---|
| user | ObjectId -> users | yes | owner |
| fullName | String | yes | max 80 |
| email | String | yes | lowercase, max 254 |
| company, jobTitle | String | no | max 120 |
| relationshipType | String | no | alumni, college-senior, hr, recruiter, employee, other (default) |
| linkedinUrl | String | no | http(s), max 200 |
| notes | String | no | max 2000; untrusted text for the AI |
| status | String | no | active (default), archived |
| createdAt, updatedAt | Date | auto | timestamps |

Unique index: user + email. Index: user + createdAt.
Later collections that point to a contact must be deleted along with it.

### suppressions (`server/src/models/Suppression.js`)
| Field | Type | Required | Rules |
|---|---|---|---|
| user | ObjectId -> users | yes | owner |
| emailHash | String | yes | HMAC-SHA256 of the lowercase email with SUPPRESSION_KEY. The email itself is not stored |
| reason | String | no | manual (default), opted-out |
| createdAt | Date | auto | |

Unique index: user + emailHash. Kept when the contact is deleted.

### campaigns (`server/src/models/Campaign.js`, verified in Steps 16 and 17)
| Field | Type | Required | Rules |
|---|---|---|---|
| user | ObjectId -> users | yes | owner |
| name | String | yes | max 100 |
| company, roleTitle | String | yes | max 120 |
| jobId | String | no | the company's own job reference, max 60 (added in Step 17) |
| jobUrl | String | no | http(s), max 200 |
| location | String | no | max 120 |
| jobDescription | String | no | max 10000; untrusted text for the AI |
| notes | String | no | max 2000 |
| resume | ObjectId -> resumes | no | null when none chosen; must belong to the same user |
| status | String | no | active (default), paused, completed |
| createdAt, updatedAt | Date | auto | timestamps |

Indexes: user + createdAt; user + resume.

### outreach (`server/src/models/Outreach.js`, verified in Step 17)
| Field | Type | Required | Rules |
|---|---|---|---|
| user | ObjectId -> users | yes | owner |
| campaign | ObjectId -> campaigns | yes | |
| contact | ObjectId -> contacts | yes | |
| stage | String | no | new (default), drafted, approved, scheduled, sent, replied, referral-received, declined, no-response, do-not-contact. Only `new` is used so far |
| createdAt, updatedAt | Date | auto | timestamps |

Unique index: user + campaign + contact. Index: user + contact. Deleted together with the contact or the campaign. Later collections (drafts, messages, follow-ups) must be deleted with it.

### messages (`server/src/models/Message.js`, Step 25, verified by the user; Step 26 adds event notes written when the user resolves an unclear send, no new fields)
| Field | Type | Required | Rules |
|---|---|---|---|
| user, outreach, campaign, contact, draft | ObjectId | yes | owner and what was sent |
| draftVersion | Number | yes | the version that was approved and sent |
| kind | String | yes | `initial` (follow-ups will add their own) |
| status | String | yes | `sending`, `sent`, `failed`, `unknown` |
| from, to, subject | String | yes | snapshot at send time (no body is stored here; the approved draft version holds it) |
| approvalHash | String | yes | fingerprint that was approved |
| resumeId, resumeFileName | ObjectId, String | no | the attached resume |
| gmailMessageId, gmailThreadId | String | no | set when Gmail accepted the email; the thread id is what reply detection will poll |
| sentAt | Date | no | |
| events | array of `{ status, at, note (max 200) }` | yes | audit trail of every change of state |
| createdAt, updatedAt | Date | auto | |

Indexes: unique user + outreach + kind (one email per person); user + campaign; user + contact; sparse user + gmailThreadId. Deleted with the contact or the campaign.

### schedules (`server/src/models/Schedule.js`, Step 28, issued)
One row per person (`user`, `outreach`, `kind: 'initial'`), reused when the person is scheduled again; unique index on those three. Fields: `campaign`, `contact`, `draft`, `draftVersion` (copied), `sendAt`, `status` (scheduled, running, done, cancelled, missed), `runId` (new on every scheduling; the Redis job id is `send_<runId>`), `outcome` (sent, refused, unknown, blocked), `note` (max 200, no text or secrets), `startedAt`, `events[{ status, at, note }]` (only ever added to). Other indexes: `{ status, sendAt }` (worker), `{ user, campaign }`, `{ user, contact }`. Deleted with its contact or campaign.

`messages.replyCheckedAt` (Step 34): last time Gmail was asked about the thread; index `{kind, status, replyCheckedAt}`.

### replies (`server/src/models/Reply.js`, Step 33, issued)
`user`, `outreach`, `campaign`, `contact` (ids), `gmailThreadId`, `gmailMessageId`, `kind` (`reply`, `auto-reply`, `bounce`), `fromAddress`, `receivedAt`, `detectedAt`, timestamps. Unique on `{user, gmailMessageId}`. No subject, text or snippet (D-062). Deleted with the contact or the campaign. `gmailaccounts.scopes` may now include `gmail.metadata`.

## Redis (Step 27; not MongoDB)
BullMQ keys start with `reachflow:outreach:` (jobs, wait list, counts). Redis holds only job signals (since Step 28: `send_<runId>` reminders carrying two ids), never the truth about approval, Do Not Contact or whether an email was sent (D-049). No new MongoDB collection in Step 27.

## Planned
The table below includes later additions to User.

| Collection | Holds | References | Planned unique index |
|---|---|---|---|
| User | account, password hash, master profile, encrypted integrations | | email |
| Draft (Steps 21 and 22 verified, including `basedOnVersion`, `warnings`, `approval {hash, approvedAt, acknowledgedWarnings}`, `statusHistory`; the text of a version is never changed) | user, outreach, campaign, contact, version, status (`drafted`, `under-review`, `approved`, `scheduled`, `sent`, `skipped`; only `drafted` is used so far), source (`ai` or `user`), subject, body, `ai` record (model, promptVersion, personalizationReason, factsUsed with text, missingInfo, unsupportedClaims, warnings, token usage) | Outreach | user + outreach + version |
| GmailAccount (Step 24, issued, not yet verified) | the connected Gmail address: user (unique), googleSub, email, `encryptedRefreshToken` (AES-256-GCM, `select:false`), scopes, status (`connected`, `needs-reconnect`), connectedAt, lastCheckedAt | User | user |
| Message (Step 25, verified: see the messages table above) | one email: state, Gmail ids, audit events | Outreach, Draft | user + outreach + kind |
| FollowUp | sequence, dueAt, status | Outreach, Draft | outreachId + sequence |
| EmailEvent | replies, bounces | Outreach, Message | userId + gmailMessageId |

```mermaid
erDiagram
  USER ||--o{ CONTACT : owns
  USER ||--o{ CAMPAIGN : owns
  USER ||--o{ RESUME : uploads
  CONTACT ||--o{ OUTREACH : has
  CAMPAIGN ||--o{ OUTREACH : has
  OUTREACH ||--o{ DRAFT : has
  OUTREACH ||--o{ MESSAGE : has
  OUTREACH ||--o{ FOLLOWUP : has
  OUTREACH ||--o{ EMAILEVENT : receives
```

## SendSettings (Step 31, verified; `minGapMinutes` added in Step 32)
One row per user, unique on `user`. Fields: `timeZone` (IANA name), `days` (numbers 0 to 6, 0 = Sunday), `startTime` and `endTime` ("HH:MM", end may be "24:00"), `dailyLimit` (1 to 50), `minGapMinutes` (0 to 240, default 5; rows saved before Step 32 read as 5), timestamps. No row means the defaults (UTC on the server, Monday to Friday, 09:00 to 18:00, 20 a day). The daily count is not stored: it is counted from `Message` (status sending, sent or unknown, by `createdAt`) and `Schedule` (scheduled or running, by `sendAt`).
