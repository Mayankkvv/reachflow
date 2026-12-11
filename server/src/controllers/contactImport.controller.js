import { importContacts } from '../services/contactImport.service.js';

export async function importMyContacts(req, res) {
  const report = await importContacts(req.user.id, req.file, res.locals.query);
  const message = report.dryRun
    ? 'Preview only. Nothing was saved'
    : `${report.importedCount} contacts imported`;

  res.json({ success: true, message, data: report });
}