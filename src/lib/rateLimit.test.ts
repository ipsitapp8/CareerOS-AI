import { describe, it, expect } from 'vitest';
import { RateLimiter, clientKey } from './rateLimit';

describe('RateLimiter', () => {
  it('allows requests up to the limit and rejects the next one', () => {
    const limiter = new RateLimiter({ limit: 3, windowMs: 1000 });

    expect(limiter.check('user', 0).allowed).toBe(true);
    expect(limiter.check('user', 0).allowed).toBe(true);
    expect(limiter.check('user', 0).allowed).toBe(true);
    expect(limiter.check('user', 0).allowed).toBe(false);
  });

  it('reports how many requests remain in the window', () => {
    const limiter = new RateLimiter({ limit: 3, windowMs: 1000 });

    expect(limiter.check('user', 0).remaining).toBe(2);
    expect(limiter.check('user', 0).remaining).toBe(1);
    expect(limiter.check('user', 0).remaining).toBe(0);
  });

  it('tracks each key independently', () => {
    const limiter = new RateLimiter({ limit: 1, windowMs: 1000 });

    expect(limiter.check('alice', 0).allowed).toBe(true);
    expect(limiter.check('alice', 0).allowed).toBe(false);
    expect(limiter.check('bob', 0).allowed).toBe(true);
  });

  it('lets requests through again once the window slides past them', () => {
    const limiter = new RateLimiter({ limit: 2, windowMs: 1000 });

    limiter.check('user', 0);
    limiter.check('user', 500);
    expect(limiter.check('user', 900).allowed).toBe(false);

    // The request at t=0 has now expired, freeing one slot.
    expect(limiter.check('user', 1001).allowed).toBe(true);
    // The one at t=500 is still inside the window, so the slot is used up again.
    expect(limiter.check('user', 1002).allowed).toBe(false);
  });

  it('reports a retryAfter that covers the oldest request in the window', () => {
    const limiter = new RateLimiter({ limit: 1, windowMs: 60_000 });

    limiter.check('user', 0);
    const result = limiter.check('user', 10_000);

    expect(result.allowed).toBe(false);
    // 50s remain on the request made at t=0.
    expect(result.retryAfter).toBe(50);
  });

  it('always reports at least one second of retryAfter', () => {
    const limiter = new RateLimiter({ limit: 1, windowMs: 1000 });

    limiter.check('user', 0);
    expect(limiter.check('user', 999).retryAfter).toBe(1);
  });

  it('evicts the least recently used key instead of growing without bound', () => {
    const limiter = new RateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });

    limiter.check('a', 0);
    limiter.check('b', 0);
    // 'a' is now the least recently used, so adding 'c' should evict it.
    limiter.check('c', 0);

    expect(limiter.check('a', 0).allowed).toBe(true);
    // 'b' and 'c' are still tracked and still limited.
    expect(limiter.check('c', 0).allowed).toBe(false);
  });

  it('treats a re-checked key as recently used, protecting it from eviction', () => {
    const limiter = new RateLimiter({ limit: 5, windowMs: 60_000, maxKeys: 2 });

    limiter.check('a', 0);
    limiter.check('b', 0);
    limiter.check('a', 1); // 'a' becomes most recently used, so 'b' is now the oldest.
    limiter.check('c', 2); // evicts 'b'

    expect(limiter.check('a', 3).remaining).toBe(2); // still holding a's three hits
  });

  it('clears all state on reset', () => {
    const limiter = new RateLimiter({ limit: 1, windowMs: 60_000 });

    limiter.check('user', 0);
    expect(limiter.check('user', 0).allowed).toBe(false);

    limiter.reset();
    expect(limiter.check('user', 0).allowed).toBe(true);
  });
});

describe('clientKey', () => {
  it('uses the first address in x-forwarded-for', () => {
    const req = new Request('https://example.com', {
      headers: { 'x-forwarded-for': '203.0.113.7, 70.41.3.18' },
    });
    expect(clientKey(req)).toBe('203.0.113.7');
  });

  it('falls back to x-real-ip', () => {
    const req = new Request('https://example.com', {
      headers: { 'x-real-ip': '198.51.100.4' },
    });
    expect(clientKey(req)).toBe('198.51.100.4');
  });

  it('returns a stable placeholder when no address header is present', () => {
    expect(clientKey(new Request('https://example.com'))).toBe('unknown');
  });
});
