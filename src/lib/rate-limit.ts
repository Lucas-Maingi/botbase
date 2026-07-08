/**
 * Sliding-window in-memory rate limiter for the public chat endpoint.
 *
 * Good enough for a single Node instance / one serverless region. For
 * horizontally scaled production, swap this for Upstash Redis
 * (@upstash/ratelimit) — the call-site contract stays identical.
 */
const WINDOW_MS = 60_000;
const buckets = new Map<string, number[]>();
let lastSweep = Date.now();

export function checkRateLimit(key: string, maxPerMinute = 20): boolean {
  const now = Date.now();

  // Periodic sweep so idle keys don't leak memory.
  if (now - lastSweep > 5 * WINDOW_MS) {
    lastSweep = now;
    buckets.forEach((timestamps, k) => {
      if (timestamps.every((t) => now - t > WINDOW_MS)) buckets.delete(k);
    });
  }

  const timestamps = (buckets.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (timestamps.length >= maxPerMinute) {
    buckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  buckets.set(key, timestamps);
  return true;
}
