import { Campaign } from '../models/Campaign.js';
import { Contact } from '../models/Contact.js';
import { Schedule } from '../models/Schedule.js';
import { countForDay, loadSettings } from './sendSettings.service.js';

const UPCOMING_LIMIT = 100;
const RECENT_LIMIT = 50;

const toItem = (row, campaigns, contacts) => ({
  id: String(row._id),
  campaignId: String(row.campaign),
  outreachId: String(row.outreach),
  campaignName: campaigns.get(String(row.campaign)) ?? 'Deleted campaign',
  contactName: contacts.get(String(row.contact)) ?? 'Deleted contact',
  status: row.status,
  sendAt: row.sendAt,
  outcome: row.outcome ?? null,
  note: row.note ?? null,
  draftVersion: row.draftVersion,
});

// Everything the user has scheduled, in every campaign:
//  - upcoming: waiting or sending now, soonest first
//  - recent: finished, cancelled or missed, newest first
//  - today: how much of the daily limit is used
// Only this user's rows are ever read: every query starts from the verified user id
export async function getOverview(userId) {
  const [upcoming, recent, settings] = await Promise.all([
    Schedule.find({ user: userId, status: { $in: ['scheduled', 'running'] } })
      .sort({ sendAt: 1 })
      .limit(UPCOMING_LIMIT)
      .lean(),
    Schedule.find({ user: userId, status: { $in: ['done', 'cancelled', 'missed'] } })
      .sort({ updatedAt: -1 })
      .limit(RECENT_LIMIT)
      .lean(),
    loadSettings(userId),
  ]);

  const rows = [...upcoming, ...recent];
  const [campaignRows, contactRows] = await Promise.all([
    Campaign.find({ user: userId, _id: { $in: [...new Set(rows.map((row) => String(row.campaign)))] } })
      .select('name')
      .lean(),
    Contact.find({ user: userId, _id: { $in: [...new Set(rows.map((row) => String(row.contact)))] } })
      .select('fullName')
      .lean(),
  ]);
  const campaigns = new Map(campaignRows.map((row) => [String(row._id), row.name]));
  const contacts = new Map(contactRows.map((row) => [String(row._id), row.fullName]));

  const { used } = await countForDay(userId, settings, new Date());
  return {
    upcoming: upcoming.map((row) => toItem(row, campaigns, contacts)),
    recent: recent.map((row) => toItem(row, campaigns, contacts)),
    today: { sent: used, limit: settings.dailyLimit },
  };
}
