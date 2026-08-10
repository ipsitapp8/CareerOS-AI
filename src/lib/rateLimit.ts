export interface RateLimitResult {
  allowed: boolean;
  /** Requests still available in the current window. */
  remaining: number;
  /** Seconds until the oldest request in the window expires. 0 when not limited. */
  retryAfter: number;
}

export interface RateLimiterOptions {
  /** Maximum number of requests permitted per window. */
  limit: number;
  /** Length of the sliding window, in milliseconds. */
  windowMs: number;
  /** Number of distinct keys to track before evicting the least recently seen. */
  maxKeys?: number;
}

/**
 * In-process sliding-window rate limiter.
 *
 * Keys are held in a `Map`, which preserves insertion order, so re-inserting a key on
 * every hit makes the first entry the least recently used — that is what gets evicted
 * once `maxKeys` is reached. Without that bound the map would grow with every unique
 * caller and leak for the lifetime of the process.
 *
 * Because state lives in memory, limits are per-instance. A multi-instance deployment
 * should back this with Redis (or an edge rate limiter) instead; the interface is kept
 * narrow so that swap only touches this file.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;

  constructor({ limit, windowMs, maxKeys = 10_000 }: RateLimiterOptions) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
  }

  /**
   * Records a request against `key` and reports whether it is permitted.
   */
  check(key: string, now = Date.now()): RateLimitResult {
    const active = (this.hits.get(key) ?? []).filter(
      (timestamp) => now - timestamp < this.windowMs
    );

    if (active.length >= this.limit) {
      this.touch(key, active);
      const oldest = active[0];
      return {
        allowed: false,
        remaining: 0,
        retryAfter: Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000)),
      };
    }

    active.push(now);
    this.touch(key, active);
    return { allowed: true, remaining: this.limit - active.length, retryAfter: 0 };
  }

  /** Clears all recorded state. Intended for tests. */
  reset() {
    this.hits.clear();
  }

  /** Re-inserts a key so it becomes the most recently used, then evicts the oldest if over capacity. */
  private touch(key: string, timestamps: number[]) {
    this.hits.delete(key);
    this.hits.set(key, timestamps);

    while (this.hits.size > this.maxKeys) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey === undefined) break;
      this.hits.delete(oldestKey);
    }
  }
}

/** Guards the expensive model-backed endpoints (resume analysis, career coach). */
export const aiRateLimiter = new RateLimiter({ limit: 5, windowMs: 60_000 });

/** Guards account creation so the signup endpoint can't be used to mass-register accounts. */
export const signupRateLimiter = new RateLimiter({ limit: 5, windowMs: 15 * 60_000 });

/**
 * Best-effort client identity for unauthenticated endpoints. Proxy headers are spoofable,
 * so this is a speed bump for casual abuse, not an authorization boundary.
 */
export function clientKey(req: Request) {
  const forwarded = req.headers.get('x-forwarded-for');
  return forwarded?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
}
