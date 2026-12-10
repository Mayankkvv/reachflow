import express from 'express';
import healthRoutes from './routes/health.routes.js';

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => {
  res.json({ success: true, message: 'ReachFlow API is running' });
});

app.use('/api/health', healthRoutes);

// No route matched
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Central error handler
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    success: false,
    message: status < 500 ? 'Invalid request' : 'Something went wrong',
  });
});

export default app;