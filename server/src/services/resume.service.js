import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Campaign } from '../models/Campaign.js';
import { Resume } from '../models/Resume.js';
import { AppError } from '../utils/AppError.js';

export const MAX_RESUMES = 5;

const notFound = () => new AppError(404, 'Resume not found');

// What the browser is allowed to see (never the file bytes or the hash)
function toPublicResume(resume) {
  return {
    id: resume._id.toString(),
    fileName: resume.fileName,
    size: resume.size,
    uploadedAt: resume.createdAt,
  };
}

// The file name comes from the user's computer, so clean it before storing
function cleanFileName(name) {
  const base = name
    .split(/[/\\]/)
    .pop()
    .replace(/\p{C}/gu, '') // control and invisible characters
    .replace(/\.pdf$/i, '')
    .trim()
    .slice(0, 100);

  return `${base || 'resume'}.pdf`;
}

// Real PDF files start with "%PDF-", whatever the name or type claims
function isPdf(buffer) {
  return buffer.subarray(0, 5).toString('latin1') === '%PDF-';
}

// Always filter by owner too, so one user can never reach another's file
function ownedBy(userId, resumeId) {
  if (!mongoose.isValidObjectId(resumeId)) throw notFound();
  return { _id: resumeId, user: userId };
}

export async function listResumes(userId) {
  const resumes = await Resume.find({ user: userId }).sort({ createdAt: -1 });
  return resumes.map(toPublicResume);
}

export async function addResume(userId, file) {
  if (!file) throw new AppError(400, 'Choose a PDF file to upload');
  if (!isPdf(file.buffer)) throw new AppError(400, 'Only PDF files are allowed');

  const count = await Resume.countDocuments({ user: userId });
  if (count >= MAX_RESUMES) {
    throw new AppError(409, `You can keep up to ${MAX_RESUMES} resumes. Delete one first`);
  }

  try {
    const resume = await Resume.create({
      user: userId,
      fileName: cleanFileName(file.originalname),
      size: file.size,
      sha256: createHash('sha256').update(file.buffer).digest('hex'),
      data: file.buffer,
    });
    return toPublicResume(resume);
  } catch (error) {
    // 11000 is MongoDB's "unique index already has this value"
    if (error.code === 11000) {
      throw new AppError(409, 'You have already uploaded this file');
    }
    throw error;
  }
}

export async function getResumeFile(userId, resumeId) {
  const resume = await Resume.findOne(ownedBy(userId, resumeId)).select('+data');
  if (!resume) throw notFound();
  return { fileName: resume.fileName, data: resume.data };
}

export async function removeResume(userId, resumeId) {
  const filter = ownedBy(userId, resumeId);

  // A campaign must never point at a resume that no longer exists
  const inUse = await Campaign.countDocuments({ user: userId, resume: resumeId });
  if (inUse > 0) {
    const noun = inUse === 1 ? 'campaign' : 'campaigns';
    throw new AppError(
      409,
      `This resume is used by ${inUse} ${noun}. Choose another resume there, or delete ${inUse === 1 ? 'it' : 'them'}, first`
    );
  }

  const resume = await Resume.findOneAndDelete(filter);
  if (!resume) throw notFound();
}