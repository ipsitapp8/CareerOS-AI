import { config as loadEnv } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

/**
 * drizzle-kit runs as its own CLI process, outside Next's runtime, so nothing has loaded
 * `.env` for it. Without this the config silently fell back to the development default
 * connection string and pointed migrations at a completely different database than the one
 * the app uses — `db:migrate` reported success while applying nothing.
 *
 * Loaded before reading `process.env` below, and deliberately not routed through
 * `src/config/env.ts`: that module's dev fallbacks are the very thing that made the failure
 * silent. Here a missing URL should be loud.
 */
loadEnv();

const url = process.env.DATABASE_URL;

if (!url) {
  throw new Error(
    'DATABASE_URL is not set. Copy .env.example to .env and fill it in before running drizzle-kit.'
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: { url },
  // Surfaces the target database on every command, so it is obvious when the CLI is pointed
  // somewhere unexpected.
  verbose: true,
  strict: true,
});
