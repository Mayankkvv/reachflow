import app from './app.js';

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, (error) => {
  if (error) {
    console.error('Server failed to start:', error.message);
    process.exit(1);
  }
  console.log(`ReachFlow API listening on http://localhost:${PORT}`);
});