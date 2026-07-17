/**
 * Simple in-memory sliding window rate limiter to protect expensive AI endpoints.
 */
class RateLimiter {
  // Map of userId -> array of request timestamps (ms)
  private requests = new Map<string, number[]>();
  
  // Rate limit config: 5 requests per 60 seconds
  private readonly LIMIT = 5;
  private readonly WINDOW_MS = 60000; // 1 minute

  /**
   * Checks if a user has exceeded their rate limit.
   * Returns true if request is allowed, false if rate limited.
   */
  public checkLimit(userId: string): boolean {
    const now = Date.now();
    const userRequests = this.requests.get(userId) || [];

    // Filter out requests older than the sliding window
    const activeRequests = userRequests.filter(
      (timestamp) => now - timestamp < this.WINDOW_MS
    );

    if (activeRequests.length >= this.LIMIT) {
      // Limit exceeded, keep tracking the block by maintaining active list
      this.requests.set(userId, activeRequests);
      return false;
    }

    // Add current request timestamp
    activeRequests.push(now);
    this.requests.set(userId, activeRequests);
    return true;
  }
}

// Export singleton instance
export const aiRateLimiter = new RateLimiter();
