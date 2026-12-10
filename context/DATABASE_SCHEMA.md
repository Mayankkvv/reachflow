# Database schema

Atlas database `reachflow` is connected. No Mongoose models exist yet. Everything below is PLANNED. Fields, types, defaults and validation are recorded when each model is built.

| Collection | Holds | References | Planned unique index |
|---|---|---|---|
| User | account, password hash, master profile, encrypted integrations | | email |
| Resume | PDF bytes + metadata | User | |
| Contact | details, relationship type, notes | User | userId + email |
| Campaign | job details, JD, status | User, Resume | |
| Outreach | one contact in one campaign; stage, timeline | User, Contact, Campaign | userId + campaignId + contactId |
| Draft | subject, body, version, status, approval hash, prompt version | Outreach | |
| Message | one send attempt: state, Gmail ids | Outreach, Draft | draftId |
| FollowUp | sequence, dueAt, status | Outreach, Draft | outreachId + sequence |
| EmailEvent | replies, bounces | Outreach, Message | userId + gmailMessageId |
| SuppressionList | keyed hash of the email | User | userId + emailHash |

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
