import { z } from 'zod';

/**
 * Development-only fallbacks. These exist so `npm run dev` works after a bare `git clone`,
 * and are deliberately *not* applied in production — see `parseEnv` below.
 */
const DEV_DEFAULTS = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/career_os_ai',
  NEXTAUTH_SECRET: 'insecure-development-secret-do-not-use-in-production',
  NEXTAUTH_URL: 'http://localhost:3000',
} as const;

const NODE_ENVS = ['development', 'production', 'test'] as const;

const envSchema = z.object({
  // Constrained by protocol: a bare `z.url()` accepts anything with a scheme, so a typo like
  // `localhost:5432/app` would validate and only fail later at connection time.
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: 'DATABASE_URL must be a postgresql:// connection URL',
  }),
  NEXTAUTH_SECRET: z
    .string()
    .min(
      32,
      'NEXTAUTH_SECRET must be at least 32 characters (generate one with `openssl rand -base64 32`)'
    ),
  NEXTAUTH_URL: z.url({
    protocol: /^https?$/,
    error: 'NEXTAUTH_URL must be an http(s) URL, e.g. https://your-app.example.com',
  }),
  OPENAI_API_KEY: z.string().min(1).optional(),
  NODE_ENV: z.enum(NODE_ENVS).default('development'),
});

export type Env = z.infer<typeof envSchema>;

/** Treats blank env vars as unset, so an empty line in `.env` falls back instead of failing. */
function stripEmpty(source: NodeJS.ProcessEnv) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== '')
  );
}

/**
 * Validates the process environment at import time.
 *
 * In production a missing or weak value is fatal: booting with a placeholder
 * `NEXTAUTH_SECRET` would let anyone forge a session cookie, so failing loudly at startup is
 * strictly safer than silently defaulting. Outside production the dev fallbacks are filled
 * in and a warning is printed instead, so a fresh clone still runs.
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const isProd = source.NODE_ENV === 'production';
  const candidate = isProd ? source : { ...DEV_DEFAULTS, ...stripEmpty(source) };

  const result = envSchema.safeParse(candidate);
  if (result.success) return result.data;

  const details = result.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');

  if (isProd) {
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  console.warn(`⚠️  Environment configuration problems:\n${details}`);

  // The recovery path must not reintroduce the invalid values it is recovering from, so
  // NODE_ENV is only carried over when it is one this app understands.
  const nodeEnv = NODE_ENVS.find((value) => value === source.NODE_ENV) ?? 'development';
  return envSchema.parse({ ...DEV_DEFAULTS, NODE_ENV: nodeEnv });
}

export const env = parseEnv();

export const isProduction = env.NODE_ENV === 'production';
