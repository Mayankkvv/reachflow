import mongoose from 'mongoose';
import { Campaign } from '../models/Campaign.js';
import { Draft } from '../models/Draft.js';
import { Message } from '../models/Message.js';
import { Reply } from '../models/Reply.js';
import { Schedule } from '../models/Schedule.js';
import { Outreach } from '../models/Outreach.js';
import { Resume } from '../models/Resume.js';
import { AppError } from '../utils/AppError.js';

const notFound = () => new AppError(404, 'Campaign not found');

// What the browser is allowed to see. "resume" is only the ID and the name
function toPublicCampaign(campaign, resume) {
  return {
    id: campaign._id.toString(),
    name: campaign.name,
    company: campaign.company,
    roleTitle: campaign.roleTitle,
    jobId: campaign.jobId,
    jobUrl: campaign.jobUrl,
    location: campaign.location,
    jobDescription: campaign.jobDescription,
    notes: campaign.notes,
    status: campaign.status,
    resume: resume ? { id: resume._id.toString(), fileName: resume.fileName } : null,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
  };
}

// Always filter by owner too, so one user can never reach another's campaign
function ownedBy(userId, campaignId) {
  if (!mongoose.isValidObjectId(campaignId)) throw notFound();
  return { _id: campaignId, user: userId };
}

export async function findCampaign(userId, campaignId) {
  const campaign = await Campaign.findOne(ownedBy(userId, campaignId));
  if (!campaign) throw notFound();
  return campaign;
}

// The chosen resume must be one of this user's own. Returns null for "none"
async function findOwnedResume(userId, resumeId) {
  if (!resumeId) return null;

  const resume = await Resume.findOne({ _id: resumeId, user: userId }).select('fileName');
  if (!resume) {
    const message = 'Choose one of your own resumes';
    throw new AppError(400, message, [{ field: 'resumeId', message }]);
  }
  return resume;
}

// One database question for the whole page, not one per campaign
async function withResumes(userId, campaigns) {
  const ids = [...new Set(campaigns.filter((c) => c.resume).map((c) => c.resume.toString()))];
  const resumes = ids.length
    ? await Resume.find({ _id: { $in: ids }, user: userId }).select('fileName')
    : [];
  const byId = new Map(resumes.map((resume) => [resume._id.toString(), resume]));

  return campaigns.map((campaign) =>
    toPublicCampaign(campaign, campaign.resume ? byId.get(campaign.resume.toString()) : null)
  );
}

export async function listCampaigns(userId, { status, page, limit }) {
  const filter = { user: userId };
  if (status) filter.status = status;

  const [campaigns, total] = await Promise.all([
    Campaign.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Campaign.countDocuments(filter),
  ]);

  return {
    campaigns: await withResumes(userId, campaigns),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function createCampaign(userId, { resumeId, ...data }) {
  const resume = await findOwnedResume(userId, resumeId);

  // user is set last, so the request body can never choose the owner
  const campaign = await Campaign.create({ ...data, resume: resume?._id ?? null, user: userId });
  return toPublicCampaign(campaign, resume);
}

export async function getCampaign(userId, campaignId) {
  const campaign = await findCampaign(userId, campaignId);
  return (await withResumes(userId, [campaign]))[0];
}

// Replaces the whole campaign. A missing resumeId clears the resume
export async function updateCampaign(userId, campaignId, { resumeId, ...data }) {
  const campaign = await findCampaign(userId, campaignId);
  const resume = await findOwnedResume(userId, resumeId);

  campaign.set({ ...data, resume: resume?._id ?? null });
  await campaign.save(); // runs Mongoose validation
  return toPublicCampaign(campaign, resume);
}

// The campaign's outreach records, drafts, schedules and sent-message records go with it
export async function removeCampaign(userId, campaignId) {
  const campaign = await Campaign.findOneAndDelete(ownedBy(userId, campaignId));
  if (!campaign) throw notFound();

  await Outreach.deleteMany({ user: userId, campaign: campaign._id });
  await Draft.deleteMany({ user: userId, campaign: campaign._id });
  await Message.deleteMany({ user: userId, campaign: campaign._id });
  await Schedule.deleteMany({ user: userId, campaign: campaign._id });
  await Reply.deleteMany({ user: userId, campaign: campaign._id });
}
