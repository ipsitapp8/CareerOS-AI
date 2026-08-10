import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseEnv } from './env';

const VALID_SECRET = 'a'.repeat(32);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseEnv in production', () => {
  const base = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://user:pw@db.example.com:5432/app',
    NEXTAUTH_SECRET: VALID_SECRET,
    NEXTAUTH_URL: 'https://careeros.example.com',
  } as NodeJS.ProcessEnv;

  it('accepts a fully configured environment', () => {
    const env = parseEnv(base);

    expect(env.NODE_ENV).toBe('production');
    expect(env.NEXTAUTH_URL).toBe('https://careeros.example.com');
  });

  it('throws rather than falling back to a development secret', () => {
    expect(() => parseEnv({ ...base, NEXTAUTH_SECRET: undefined })).toThrow(
      /Invalid environment configuration/
    );
  });

  it('rejects a secret short enough to be guessable', () => {
    expect(() => parseEnv({ ...base, NEXTAUTH_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('throws when the database URL is missing or malformed', () => {
    expect(() => parseEnv({ ...base, DATABASE_URL: undefined })).toThrow();
    expect(() => parseEnv({ ...base, DATABASE_URL: 'not a url' })).toThrow(/DATABASE_URL/);
  });

  it('throws when NEXTAUTH_URL is not a URL', () => {
    expect(() => parseEnv({ ...base, NEXTAUTH_URL: 'localhost:3000' })).toThrow(/NEXTAUTH_URL/);
  });

  it('names every problem at once, not just the first', () => {
    let message = '';
    try {
      parseEnv({ NODE_ENV: 'production' });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('NEXTAUTH_SECRET');
    expect(message).toContain('NEXTAUTH_URL');
  });

  it('treats OPENAI_API_KEY as optional', () => {
    expect(parseEnv(base).OPENAI_API_KEY).toBeUndefined();
    expect(parseEnv({ ...base, OPENAI_API_KEY: 'sk-test' }).OPENAI_API_KEY).toBe('sk-test');
  });
});

describe('parseEnv outside production', () => {
  it('fills in development defaults so a fresh clone runs', () => {
    const env = parseEnv({ NODE_ENV: 'development' });

    expect(env.DATABASE_URL).toContain('localhost:5432');
    expect(env.NEXTAUTH_URL).toBe('http://localhost:3000');
    expect(env.NEXTAUTH_SECRET.length).toBeGreaterThanOrEqual(32);
  });

  it('prefers a real value over the default when one is provided', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://custom@localhost:5433/mine',
    });

    expect(env.DATABASE_URL).toBe('postgresql://custom@localhost:5433/mine');
  });

  it('treats a blank value as unset rather than as a validation failure', () => {
    const env = parseEnv({ NODE_ENV: 'development', NEXTAUTH_URL: '' });

    expect(env.NEXTAUTH_URL).toBe('http://localhost:3000');
  });

  it('warns instead of throwing when a provided value is invalid', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const env = parseEnv({ NODE_ENV: 'development', DATABASE_URL: 'nonsense' });

    expect(warn).toHaveBeenCalled();
    expect(env.DATABASE_URL).toContain('localhost:5432');
  });

  it('defaults NODE_ENV to development when it is unset', () => {
    expect(parseEnv({} as NodeJS.ProcessEnv).NODE_ENV).toBe('development');
  });

  it('rejects an unrecognised NODE_ENV', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Next narrows ProcessEnv['NODE_ENV'] to its own union, but nothing stops a real
    // deployment exporting something else — which is the case under test.
    const env = parseEnv({ NODE_ENV: 'staging' } as unknown as NodeJS.ProcessEnv);

    // Falls back rather than booting with an environment nothing else understands.
    expect(env.NODE_ENV).toBe('development');
    expect(warn).toHaveBeenCalled();
  });
});
