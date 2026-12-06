import { useCallback, useSyncExternalStore } from 'react';

// Small localStorage-backed store so compare, recently viewed and saved searches stay in sync across components.
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();
const EMPTY: never[] = [];

function read<T>(key: string): T[] {
    let raw: string | null = null;
    try {
        raw = localStorage.getItem(key);
    } catch {
        return EMPTY;
    }
    const hit = cache.get(key);
    if (hit && hit.raw === raw) return hit.value as T[];
    let value: unknown = EMPTY;
    try {
        const parsed = raw ? JSON.parse(raw) : EMPTY;
        if (Array.isArray(parsed)) value = parsed;
    } catch { /* corrupted entry: treat as empty */ }
    cache.set(key, { raw, value });
    return value as T[];
}

export function writeList<T>(key: string, update: (current: T[]) => T[]) {
    try {
        localStorage.setItem(key, JSON.stringify(update(read<T>(key))));
    } catch { /* storage full or blocked */ }
    listeners.forEach(l => l());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

export function useLocalList<T>(key: string) {
    const list = useSyncExternalStore(subscribe, () => read<T>(key));
    const update = useCallback((fn: (current: T[]) => T[]) => writeList<T>(key, fn), [key]);
    return [list, update] as const;
}

export const COMPARE_KEY = 'zg:compare';
export const RECENT_KEY = 'zg:recent';
export const SEARCHES_KEY = 'zg:saved-searches';
export const MAX_COMPARE = 4;

export interface SavedSearch {
    name: string;
    query: string;
    createdAt: string;
}
