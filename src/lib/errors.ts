import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'INTERNAL_SERVER_ERROR';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_FAILED: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  INTERNAL_SERVER_ERROR: 500,
};

/**
 * An error that carries an API error code, so route handlers can map failures to
 * HTTP status codes without inspecting error message strings.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS_BY_CODE[code];
  }
}

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string };
}

/** Builds the standard `{ error: { code, message } }` response used by every v1 endpoint. */
export function errorResponse(code: ErrorCode, message: string) {
  return NextResponse.json<ApiErrorBody>(
    { error: { code, message } },
    { status: STATUS_BY_CODE[code] }
  );
}

export function unauthorizedResponse() {
  return errorResponse('UNAUTHORIZED', 'You must be signed in');
}

export function notFoundResponse(resource = 'Resource') {
  return errorResponse('NOT_FOUND', `${resource} not found`);
}

/** 429 with a `Retry-After` header so clients can back off intelligently. */
export function rateLimitedResponse(retryAfterSeconds: number, message: string) {
  const response = errorResponse('RATE_LIMITED', message);
  response.headers.set('Retry-After', String(retryAfterSeconds));
  return response;
}

export function validationResponse(error: ZodError) {
  return errorResponse('VALIDATION_FAILED', error.issues[0]?.message ?? 'Invalid request body');
}

/** Depth limit for the cause walk below — guards against a cyclic `cause` chain. */
const MAX_CAUSE_DEPTH = 5;

/**
 * Reports whether an error — or anything it wraps — carries the given PostgreSQL SQLSTATE.
 *
 * Drizzle wraps driver errors in a `DrizzleQueryError` and puts the original `pg` error on
 * `cause`, so the SQLSTATE is not on the top-level object. Checking only the top level makes
 * a constraint violation look like an unhandled failure and turns an expected 409 into a 500.
 */
export function hasPostgresCode(error: unknown, code: string): boolean {
  let current = error;

  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (typeof current !== 'object' || current === null) return false;
    if ((current as { code?: unknown }).code === code) return true;
    current = (current as { cause?: unknown }).cause;
  }

  return false;
}

/**
 * Terminal error handler for route handlers. `AppError`s surface their own code and
 * message; anything else is logged server-side and reported as an opaque 500 so that
 * internal details (SQL, file paths, stack traces) never reach the client.
 */
export function handleRouteError(context: string, error: unknown) {
  if (error instanceof AppError) {
    return errorResponse(error.code, error.message);
  }
  console.error(`${context}:`, error);
  return errorResponse('INTERNAL_SERVER_ERROR', 'Something went wrong. Please try again.');
}
