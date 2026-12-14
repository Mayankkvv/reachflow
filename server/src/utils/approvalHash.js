import { createHash } from 'node:crypto';

// A fingerprint of exactly what the user approved: who it goes to, the subject,
// the text and which resume is attached. If any of these change later, the
// fingerprint changes and the approval no longer counts.
// Phase 6 recomputes this right before sending and refuses on a mismatch
export function approvalHash({ email, subject, body, resumeId }) {
  const canonical = JSON.stringify({
    to: email.trim().toLowerCase(),
    subject,
    body,
    resume: resumeId ? String(resumeId) : null,
  });
  return createHash('sha256').update(canonical).digest('hex');
}