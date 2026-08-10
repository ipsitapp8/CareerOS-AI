import { describe, it, expect, vi, afterEach } from 'vitest';
import { z } from 'zod';
import {
  AppError,
  errorResponse,
  handleRouteError,
  hasPostgresCode,
  notFoundResponse,
  rateLimitedResponse,
  unauthorizedResponse,
  validationResponse,
} from './errors';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AppError', () => {
  it('maps each error code to its HTTP status', () => {
    expect(new AppError('NOT_FOUND', 'x').status).toBe(404);
    expect(new AppError('VALIDATION_FAILED', 'x').status).toBe(400);
    expect(new AppError('UNAUTHORIZED', 'x').status).toBe(401);
    expect(new AppError('CONFLICT', 'x').status).toBe(409);
    expect(new AppError('RATE_LIMITED', 'x').status).toBe(429);
    expect(new AppError('PAYLOAD_TOO_LARGE', 'x').status).toBe(413);
    expect(new AppError('UNSUPPORTED_MEDIA_TYPE', 'x').status).toBe(415);
  });

  it('is a real Error, so it survives throw/catch and instanceof checks', () => {
    const error = new AppError('NOT_FOUND', 'Resume not found');

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('Resume not found');
    expect(error.name).toBe('AppError');
  });
});

describe('response builders', () => {
  it('wraps the code and message in the standard error envelope', async () => {
    const response = errorResponse('NOT_FOUND', 'Missing');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Missing' },
    });
  });

  it('builds a 401 for unauthenticated callers', async () => {
    const response = unauthorizedResponse();

    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHORIZED');
  });

  it('names the missing resource in the 404 message', async () => {
    expect((await notFoundResponse('Document').json()).error.message).toBe('Document not found');
  });

  it('sets Retry-After on a rate-limit response', () => {
    const response = rateLimitedResponse(42, 'Slow down');

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('42');
  });

  it('surfaces the first Zod issue message', async () => {
    const parsed = z.object({ email: z.email('Invalid email address') }).safeParse({ email: 'x' });

    expect(parsed.success).toBe(false);
    const response = validationResponse(parsed.error!);

    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toBe('Invalid email address');
  });
});

describe('hasPostgresCode', () => {
  it('matches a SQLSTATE on the error itself', () => {
    expect(hasPostgresCode(Object.assign(new Error('dup'), { code: '23505' }), '23505')).toBe(true);
  });

  it('matches a SQLSTATE on a wrapped cause', () => {
    // Drizzle's shape: DrizzleQueryError wrapping the original pg error. Checking only the
    // top level made duplicate signups return 500 instead of 409.
    const wrapped = new Error('Failed query: insert into "users" …', {
      cause: Object.assign(new Error('duplicate key value'), { code: '23505' }),
    });

    expect(hasPostgresCode(wrapped, '23505')).toBe(true);
  });

  it('matches through several layers of wrapping', () => {
    const deep = new Error('a', { cause: new Error('b', { cause: { code: '23505' } }) });

    expect(hasPostgresCode(deep, '23505')).toBe(true);
  });

  it('does not match a different SQLSTATE', () => {
    const wrapped = new Error('failed', { cause: { code: '23503' } });

    expect(hasPostgresCode(wrapped, '23505')).toBe(false);
  });

  it('returns false for errors carrying no code', () => {
    expect(hasPostgresCode(new Error('plain'), '23505')).toBe(false);
    expect(hasPostgresCode(null, '23505')).toBe(false);
    expect(hasPostgresCode('a string', '23505')).toBe(false);
  });

  it('terminates on a cyclic cause chain', () => {
    const a: { cause?: unknown } = {};
    a.cause = a;

    expect(hasPostgresCode(a, '23505')).toBe(false);
  });
});

describe('handleRouteError', () => {
  it('passes an AppError through with its own code and message', async () => {
    const response = handleRouteError('ctx', new AppError('NOT_FOUND', 'Resume not found'));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Resume not found' },
    });
  });

  it('does not leak internal error details to the client', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const leaky = new Error('relation "users" does not exist at /srv/app/db.ts:42');
    const response = handleRouteError('GET /applications', leaky);

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(body.error.message).not.toContain('relation');
    expect(body.error.message).not.toContain('db.ts');
  });

  it('logs unexpected errors server-side with their context', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = new Error('boom');

    handleRouteError('POST /documents', boom);

    expect(logged).toHaveBeenCalledWith('POST /documents:', boom);
  });

  it('handles non-Error throws without crashing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = handleRouteError('ctx', 'a bare string');

    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe('INTERNAL_SERVER_ERROR');
  });
});
