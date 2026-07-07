import { config } from './config.js';
import { createApp } from './app.js';
import { closeDb, getDb } from './db/database.js';

getDb();

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`);
  console.log(`Request logs API: http://localhost:${config.port}/api/logs`);
  console.log(`SQLite database: ${config.dbPath}`);
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}, shutting down...`);
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
