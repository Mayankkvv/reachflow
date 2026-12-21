// D-041: every email ReachFlow sends ends with one plain sentence that lets the person opt out.
// It is added at send time (never stored in the draft), shown in the send preview, and the
// same function is used for the preview and for the real email, so they cannot differ.
export const OPT_OUT_LINE = "If you'd rather not hear from me again, just reply and let me know, and I won't email you again.";

// The text that really goes out: the approved text, a blank line, "--", and the opt-out line.
// If the draft already ends with this exact line, it is not added a second time.
export function withOptOut(body) {
  const text = String(body ?? '').trimEnd();
  if (text.endsWith(OPT_OUT_LINE)) return text;
  return `${text}\n\n--\n${OPT_OUT_LINE}`;
}
