import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { env } from '../config/env';

const globalForDb = global as unknown as { pool: Pool | undefined };

export const pool = globalForDb.pool ?? new Pool({
  connectionString: env.DATABASE_URL,
  max: env.NODE_ENV === 'production' ? 50 : 5, // pool bounds
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

if (env.NODE_ENV !== 'production') {
  globalForDb.pool = pool;
}

export const db = drizzle(pool, { schema });
export type DbClient = typeof db;
