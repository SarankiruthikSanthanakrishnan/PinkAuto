import { defineConfig } from 'drizzle-kit';
import { env } from './src/config/env.js';

export default defineConfig({
  dialect: 'mysql',
  schema: './src/model/index.js',
  out: './drizzle',
  dbCredentials: {
    url: env.db.url,
  },
  verbose: true,
  strict: true,
});
