import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { AppError } from '../utils/AppError.js';

// Header values must never contain a line break: that is how "header injection" adds
// hidden recipients. The MIME library also neutralises them, but we refuse them first
const hasLineBreak = (value) => /[\r\n]/.test(value);

// Builds the whole email as one text, ready for Gmail (base64url of the MIME message).
// The body is plain text. The resume, if any, is attached as a PDF.
export async function buildRawMessage({ from, to, subject, body, attachment }) {
  for (const [name, value] of Object.entries({ from, to, subject })) {
    if (typeof value !== 'string' || !value.trim() || hasLineBreak(value)) {
      throw new AppError(409, `The email cannot be built: the ${name} is not valid`);
    }
  }

  const composer = new MailComposer({
    from,
    to,
    subject,
    text: body,
    attachments: attachment
      ? [{ filename: attachment.fileName, content: attachment.data, contentType: 'application/pdf' }]
      : [],
  });

  const message = await new Promise((resolve, reject) => {
    composer.compile().build((error, built) => (error ? reject(error) : resolve(built)));
  });

  return message.toString('base64url');
}