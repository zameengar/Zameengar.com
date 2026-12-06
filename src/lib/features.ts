import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { Property } from './types';

export interface CustomField { id: string; name: string; field_type: 'text' | 'number' | 'date' }

export const DB_UPDATE_HINT = 'Run supabase/migrations/0010_marketplace_features.sql (after 0009) in the Supabase SQL editor to enable this.';

let settingsRequest: Promise<Record<string, string>> | null = null;
export const reloadSettings = () => { settingsRequest = null; };

/** Platform settings as a key → value map, fetched once per visit. */
export function useSettings() {
    const [settings, setSettings] = useState<Record<string, string>>({});
    useEffect(() => {
        settingsRequest ??= Promise.resolve(supabase.from('platform_settings').select('key, value'))
            .then(({ data }) => Object.fromEntries((data ?? []).map(s => [s.key, s.value])));
        settingsRequest.then(setSettings);
    }, []);
    return settings;
}

let fieldsRequest: Promise<CustomField[]> | null = null;
export const reloadCustomFields = () => { fieldsRequest = null; };

export function useCustomFields() {
    const [fields, setFields] = useState<CustomField[]>([]);
    useEffect(() => {
        fieldsRequest ??= Promise.resolve(supabase.from('custom_fields').select('id, name, field_type').eq('is_active', true).order('sort_order').order('name'))
            .then(({ data }) => (data ?? []) as CustomField[]);
        fieldsRequest.then(setFields);
    }, []);
    return fields;
}

/** Fire-and-forget: analytics must never get in the visitor's way. */
export function trackEvent(propertyId: string, kind: 'view' | 'call' | 'whatsapp') {
    if (kind === 'view') supabase.rpc('increment_property_views', { property_id: propertyId }).then(() => {});
    else supabase.rpc('track_listing_event', { property_id: propertyId, kind }).then(() => {});
}

export function listingBadge(p: Property): { label: string; style: string } | null {
    if ((p.trending_score ?? 0) >= 10) return { label: 'Trending', style: 'bg-rose-500 text-white' };
    if ((p.views_count ?? 0) >= 50) return { label: 'Popular', style: 'bg-violet-600 text-white' };
    if (Date.now() - new Date(p.created_at).getTime() < 7 * 86400_000) return { label: 'New', style: 'bg-sky-500 text-white' };
    return null;
}

// ---------- CSV ----------
export function toCSV(rows: Record<string, unknown>[], columns: string[]) {
    const cell = (value: unknown) => {
        let text = value === null || value === undefined ? '' : String(value);
        // Stop spreadsheet programs from running user text as a formula
        if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [columns.join(','), ...rows.map(r => columns.map(c => cell(r[c])).join(','))].join('\r\n');
}

export function parseCSV(text: string): Record<string, string>[] {
    const rows: string[][] = [];
    let row: string[] = [], value = '', quoted = false;
    const input = text.replace(/^﻿/, '');
    for (let i = 0; i < input.length; i++) {
        const ch = input[i];
        if (quoted) {
            if (ch === '"' && input[i + 1] === '"') { value += '"'; i++; }
            else if (ch === '"') quoted = false;
            else value += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === ',') { row.push(value); value = ''; }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && input[i + 1] === '\n') i++;
            row.push(value); rows.push(row); row = []; value = '';
        } else value += ch;
    }
    if (value || row.length) { row.push(value); rows.push(row); }
    const [header, ...body] = rows.filter(r => r.some(v => v.trim()));
    if (!header) return [];
    return body.map(r => Object.fromEntries(header.map((h, i) => [h.trim().toLowerCase(), (r[i] ?? '').trim()])));
}

export function downloadCSV(name: string, csv: string) {
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
}

export const PROPERTY_CSV_COLUMNS = ['title', 'description', 'purpose', 'property_type', 'price', 'city', 'area', 'society', 'block', 'address', 'area_value', 'area_unit', 'bedrooms', 'bathrooms'];
