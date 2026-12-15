interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const inFlight = new Map<string, Promise<unknown>>();
const responseCache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 100;

/**
 * Deduplicate concurrent identical requests while in flight.
 */
export function dedupeRequest<T>(key: string, task: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = task().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

/**
 * Deduplicated TTL cache for read-heavy / advisory AI calls.
 * Never use for live exam papers, submissions, or mutable academic grades.
 */
export async function cachedAdvisoryRequest<T>(
  key: string,
  task: () => Promise<T>,
  ttlMs = 5 * 60 * 1000
): Promise<T> {
  const cached = responseCache.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const result = await dedupeRequest(key, task);
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
  return result;
}

/**
 * Invalidate cached entries when underlying admin PDFs or student evidence mutate.
 */
export function invalidateCachePrefix(prefix: string): void {
  for (const key of responseCache.keys()) {
    if (key.startsWith(prefix)) {
      responseCache.delete(key);
    }
  }
}
