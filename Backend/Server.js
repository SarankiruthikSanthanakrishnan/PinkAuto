import { env } from './src/config/env.js';
import app from './src/app.js';
import { testDbConnection, closeDbConnection } from './src/config/db.js';
import { ensureUploadDirectories } from './src/middleware/upload.middleware.js';

async function startServer() {
  ensureUploadDirectories();

  try {
    await testDbConnection();
    console.log(`Connected to MySQL database "${env.db.database}" at ${env.db.host}:${env.db.port}`);
  } catch (err) {
    console.warn(
      `Warning: Could not connect to MySQL at startup (${err.message}). Ensure MySQL is running and run "npm run db:push" to create tables.`
    );
  }

  const server = app.listen(env.port, () => {
    console.log(`PinkPath API running in ${env.nodeEnv} mode on http://localhost:${env.port}`);
    console.log(`Face auth provider: ${env.faceAuth.provider}`);
    console.log(`Local upload directory: ${env.upload.rootPath}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      await closeDbConnection().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
