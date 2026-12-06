import { supabase } from './supabase';
import { CARD_SELECT } from './hooks';
import { convertArea, SQFT_PER_UNIT } from './format';
import type { Property } from './types';

export const PAGE_SIZE = 12;

export const FILTER_KEYS = [
    'q', 'city', 'location', 'purpose', 'type', 'listedBy', 'minPrice', 'maxPrice',
    'beds', 'baths', 'minArea', 'maxArea', 'unit', 'verified', 'furnished',
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type Filters = Partial<Record<FilterKey, string>>;

/** The URL is the single source of truth for the search page. */
export function readFilters(params: URLSearchParams): Filters {
    const filters: Filters = {};
    for (const key of FILTER_KEYS) {
        const value = params.get(key)?.trim();
        if (value) filters[key] = value;
    }
    // Old links used purpose=buy
    const purpose = filters.purpose?.toLowerCase();
    if (purpose) filters.purpose = purpose === 'rent' ? 'Rent' : purpose === 'buy' || purpose === 'sale' ? 'Sale' : undefined;
    return filters;
}

export function toSearchString(filters: Filters, extra: Record<string, string> = {}) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filters, ...extra })) if (v) params.set(k, v);
    return params.toString();
}

// Characters that have meaning inside PostgREST filter strings
const clean = (s: string) => s.replace(/[,()"\\%*:]/g, ' ').trim();
const num = (s?: string) => (s && Number.isFinite(Number(s)) ? Number(s) : undefined);

export async function searchProperties(filters: Filters, sort: string, page: number): Promise<{ items: Property[]; total: number }> {
    let query = supabase
        .from('properties')
        .select(CARD_SELECT, { count: 'exact' })
        .eq('status', 'approved');

    if (filters.purpose) query = query.eq('purpose', filters.purpose);
    if (filters.type) query = query.eq('property_type', filters.type);
    if (filters.listedBy) query = query.eq('listed_by_type', filters.listedBy);
    if (filters.city) query = query.ilike('city', `%${clean(filters.city)}%`);
    if (filters.verified) query = query.eq('is_verified', true);
    if (filters.furnished) query = query.eq('furnished', true);

    const keyword = filters.q ? clean(filters.q) : '';
    const adId = keyword.match(/^#?(\d{1,9})$/)?.[1];
    if (adId) {
        query = query.eq('ad_id', Number(adId));
    } else if (keyword) {
        query = query.or(
            ['title', 'description', 'city', 'area', 'society', 'block', 'address']
                .map(col => `${col}.ilike.%${keyword}%`)
                .join(','),
        );
    }

    const location = filters.location ? clean(filters.location) : '';
    if (location) {
        query = query.or(['area', 'society', 'block', 'address', 'title'].map(col => `${col}.ilike.%${location}%`).join(','));
    }

    const minPrice = num(filters.minPrice);
    const maxPrice = num(filters.maxPrice);
    if (minPrice !== undefined) query = query.gte('price', minPrice);
    if (maxPrice !== undefined) query = query.lte('price', maxPrice);

    const beds = num(filters.beds);
    const baths = num(filters.baths);
    if (beds !== undefined) query = query.gte('bedrooms', beds);
    if (baths !== undefined) query = query.gte('bathrooms', baths);

    // Listings are stored in different units, so convert the range into each of them.
    const minArea = num(filters.minArea);
    const maxArea = num(filters.maxArea);
    if (minArea !== undefined || maxArea !== undefined) {
        const from = filters.unit && SQFT_PER_UNIT[filters.unit] ? filters.unit : 'Marla';
        const perUnit = Object.keys(SQFT_PER_UNIT).map(unit => {
            const parts = [`area_unit.eq."${unit}"`];
            if (minArea !== undefined) parts.push(`area_value.gte.${+convertArea(minArea, from, unit).toFixed(4)}`);
            if (maxArea !== undefined) parts.push(`area_value.lte.${+convertArea(maxArea, from, unit).toFixed(4)}`);
            return `and(${parts.join(',')})`;
        });
        query = query.or(perUnit.join(','));
    }

    query = query.order('is_featured', { ascending: false });
    if (sort === 'oldest') query = query.order('created_at', { ascending: true });
    else if (sort === 'price-asc') query = query.order('price', { ascending: true });
    else if (sort === 'price-desc') query = query.order('price', { ascending: false });
    else if (sort === 'popular') query = query.order('views_count', { ascending: false });
    else if (sort === 'trending') query = query.order('trending_score', { ascending: false }).order('created_at', { ascending: false });
    else if (sort === 'area-desc') query = query.order('area_unit').order('area_value', { ascending: false });
    else query = query.order('created_at', { ascending: false });

    const from = (page - 1) * PAGE_SIZE;
    const { data, error, count } = await query.order('id').range(from, from + PAGE_SIZE - 1);
    // The popularity columns only exist after the database migrations
    if (error && (sort === 'popular' || sort === 'trending')) return searchProperties(filters, 'newest', page);
    if (error) throw error;
    return { items: (data ?? []) as unknown as Property[], total: count ?? 0 };
}
