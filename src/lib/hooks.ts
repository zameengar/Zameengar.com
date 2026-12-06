import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { convertArea, SQFT_PER_UNIT } from './format';
import type { Property } from './types';

export const CARD_SELECT = '*, property_images(image_url, is_primary, sort_order), owner:profiles!properties_owner_id_fkey(full_name, phone)';

const cache = new Map<string, { at: number; data: Promise<unknown[]> }>();

/** Several components need the same small datasets: share one request and reuse it for a minute. */
function shared<T>(key: string, load: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 60_000) return hit.data as Promise<T[]>;
    const data = Promise.resolve(load()).then(r => {
        if (r.error) cache.delete(key);
        return (r.data ?? []) as T[];
    });
    cache.set(key, { at: Date.now(), data });
    return data;
}

/** Active city names managed by the admin, de-duplicated. */
export function useCities() {
    const [cities, setCities] = useState<string[]>([]);
    useEffect(() => {
        shared<{ city: string }>('cities', () => supabase.from('locations').select('city').eq('is_active', true).is('area', null).order('city').limit(1000))
            .then(data => setCities([...new Set(data.map(l => l.city))]));
    }, []);
    return cities;
}

/** Localities the admin has listed for one city. */
export function useLocalities(city?: string) {
    const [areas, setAreas] = useState<string[]>([]);
    useEffect(() => {
        setAreas([]);
        const name = city?.trim().replace(/[%*\\]/g, '');
        if (!name) return;
        let cancelled = false;
        shared<{ area: string }>(`areas:${name.toLowerCase()}`, () => supabase.from('locations').select('area')
            .ilike('city', name).eq('is_active', true).not('area', 'is', null).order('area').limit(1000))
            .then(data => { if (!cancelled) setAreas([...new Set(data.map(l => l.area))]); });
        return () => { cancelled = true; };
    }, [city]);
    return areas;
}

export type MarketRow = Pick<Property, 'city' | 'society' | 'area' | 'property_type' | 'purpose' | 'price' | 'area_value' | 'area_unit'>;

/** Lightweight rows of every approved listing, used for counts, area guides and the price index. */
export function useMarket() {
    const [rows, setRows] = useState<MarketRow[]>([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        shared<MarketRow>('market', () => supabase.from('properties')
            .select('city, society, area, property_type, purpose, price, area_value, area_unit')
            .eq('status', 'approved').limit(1000))
            .then(data => {
                setRows(data);
                setLoading(false);
            });
    }, []);
    return { rows, loading };
}

export function averagePerMarla(rows: MarketRow[]): number | null {
    const values = rows
        .filter(r => r.area_value > 0 && SQFT_PER_UNIT[r.area_unit])
        .map(r => r.price / convertArea(r.area_value, r.area_unit, 'Marla'));
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function countBy<T>(rows: T[], key: (row: T) => string | null | undefined) {
    const counts: Record<string, number> = {};
    for (const row of rows) {
        const k = key(row);
        if (k) counts[k] = (counts[k] ?? 0) + 1;
    }
    return counts;
}

/** Approved listings for a set of ids, in the order the ids were given. */
export function usePropertiesByIds(ids: string[]) {
    const [items, setItems] = useState<Property[]>([]);
    const [loading, setLoading] = useState(ids.length > 0);
    const key = ids.join(',');

    useEffect(() => {
        const wanted = key ? key.split(',') : [];
        if (!wanted.length) {
            setItems([]);
            setLoading(false);
            return;
        }
        let cancelled = false;
        supabase.from('properties').select(`${CARD_SELECT}, property_features(feature_name)`)
            .in('id', wanted).eq('status', 'approved')
            .then(({ data }) => {
                if (cancelled) return;
                const found = (data ?? []) as Property[];
                setItems(wanted.map(id => found.find(p => p.id === id)).filter((p): p is Property => !!p));
                setLoading(false);
            });
        return () => { cancelled = true; };
    }, [key]);

    return { items, loading };
}
