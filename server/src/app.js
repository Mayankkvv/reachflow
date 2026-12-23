import cookieParser from 'cookie-parser';
import express from 'express';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import campaignRoutes from './routes/campaign.routes.js';
import contactRoutes from './routes/contact.routes.js';
import gmailRoutes from './routes/gmail.routes.js';
import healthRoutes from './routes/health.routes.js';
import profileRoutes from './routes/profile.routes.js';
import queueRoutes from './routes/queue.routes.js';
import overviewRoutes from './routes/overview.routes.js';
import sendSettingsRoutes from './routes/sendSettings.routes.js';
import resumeRoutes from './routes/resume.routes.js';
import suppressionRoutes from './routes/suppression.routes.js';

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use('/api', csrfProtection);

app.get('/', (req, res) => {
  res.json({ success: true, message: 'ReachFlow API is running' });
});

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/suppressions', suppressionRoutes);
app.use('/api/gmail', gmailRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/settings/sending', sendSettingsRoutes);
app.use('/api/schedules', overviewRoutes);

// These two must stay last
app.use(notFound);
app.use(errorHandler);

export default app;
