import express from 'express';

const app = express();

// Don't advertise which framework we use
app.disable('x-powered-by');
// Read JSON request bodies, with a size limit
app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => {
  res.json({ success: true, message: 'ReachFlow API is running' });
});

// No route matched
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Central error handler: Express recognises it by its 4 arguments
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    success: false,
    // Never leak internal error details to the client
    message: status < 500 ? 'Invalid request' : 'Something went wrong',
  });
});

export default app;