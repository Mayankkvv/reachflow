import {
  addResume,
  getResumeFile,
  listResumes,
  removeResume,
} from '../services/resume.service.js';

export async function getMyResumes(req, res) {
  const resumes = await listResumes(req.user.id);

  res.json({ success: true, data: { resumes } });
}

export async function uploadResume(req, res) {
  const resume = await addResume(req.user.id, req.file);

  res.status(201).json({ success: true, message: 'Resume uploaded', data: { resume } });
}

export async function downloadResume(req, res) {
  const { fileName, data } = await getResumeFile(req.user.id, req.params.id);

  // Download the file instead of opening it, and do not cache it
  res.attachment(fileName);
  res.set({
    'Content-Type': 'application/pdf',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  });
  res.send(data);
}

export async function deleteResume(req, res) {
  await removeResume(req.user.id, req.params.id);

  res.json({ success: true, message: 'Resume deleted' });
}