'use client';

const store = new Map<string, unknown>();

export function getMemoryCache<T>(key: string): T | undefined {
  return store.get(key) as T | undefined;
}

export function setMemoryCache<T>(key: string, value: T): void {
  store.set(key, value);
}

export function clearMemoryCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}
