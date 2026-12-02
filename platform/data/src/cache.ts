/**
 * Stale-while-revalidate storage for network reads.
 *
 * Apps render the cached value immediately, then refresh in the background and
 * write the fresh value back. Entries are versioned so a shape change can
 * invalidate old caches without breaking the page.
 */
export type CachedResource<T> = { value: T; savedAt: string };

const PREFIX = "nomos.cache.v1.";

function storageKey(key: string) {
  return PREFIX + key;
}

export function readCachedResource<T>(key: string, isValid: (value: unknown) => value is T): CachedResource<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey(key)) || "null") as { value?: unknown; savedAt?: unknown } | null;
    if (!parsed || typeof parsed.savedAt !== "string" || !isValid(parsed.value)) return null;
    return { value: parsed.value, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function writeCachedResource<T>(key: string, value: T): CachedResource<T> {
  const entry = { value, savedAt: new Date().toISOString() };
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(storageKey(key), JSON.stringify(entry)); } catch { /* Storage may be full or unavailable; the fresh value is still returned. */ }
  }
  return entry;
}
