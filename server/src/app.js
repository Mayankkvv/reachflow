import cookieParser from 'cookie-parser';
import express from 'express';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import healthRoutes from './routes/health.routes.js';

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

// These two must stay last
app.use(notFound);
app.use(errorHandler);

export default app;