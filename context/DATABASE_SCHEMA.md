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

### campaigns (`server/src/models/Campaign.js`, verified in Step 16)
| Field | Type | Required | Rules |
|---|---|---|---|
| user | ObjectId -> users | yes | owner |
| name | String | yes | max 100 |
| company, roleTitle | String | yes | max 120 |
| jobUrl | String | no | http(s), max 200 |
| location | String | no | max 120 |
| jobDescription | String | no | max 10000; untrusted text for the AI |
| notes | String | no | max 2000 |
| resume | ObjectId -> resumes | no | null when none chosen; must belong to the same user |
| status | String | no | active (default), paused, completed |
| createdAt, updatedAt | Date | auto | timestamps |

Indexes: user + createdAt; user + resume. Step 17 (issued, not yet verified) adds a `jobId` field (max 60) and the `outreach` collection.

## Planned
The table below includes later additions to User.

| Collection | Holds | References | Planned unique index |
|---|---|---|---|
| User | account, password hash, master profile, encrypted integrations | | email |
| Campaign | job details, JD, status | User, Resume | |
| Outreach | one contact in one campaign; stage, timeline | User, Contact, Campaign | userId + campaignId + contactId |
| Draft | subject, body, version, status, approval hash, prompt version | Outreach | |
| Message | one send attempt: state, Gmail ids | Outreach, Draft | draftId |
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
