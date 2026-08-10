import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/db';

// Always executed on request — a cached health check reports the state of the build, not
// the state of the running system.
export const dynamic = 'force-dynamic';

const DB_TIMEOUT_MS = 3000;

/**
 * Liveness and readiness probe for load balancers and uptime monitors.
 *
 * Returns 200 only when the database actually answers, so an instance that has lost its
 * connection pool is taken out of rotation instead of being handed traffic it cannot serve.
 * The response deliberately carries no configuration detail or error text.
 */
export async function GET() {
  const startedAt = Date.now();

  const database = await Promise.race([
    db
      .execute(sql`select 1`)
      .then(() => 'up' as const)
      .catch(() => 'down' as const),
    new Promise<'down'>((resolve) => setTimeout(() => resolve('down'), DB_TIMEOUT_MS)),
  ]);

  const healthy = database === 'up';

  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      checks: { database },
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    },
    {
      status: healthy ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
