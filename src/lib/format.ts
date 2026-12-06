import type { Property, PropertyImage } from './types';

const trim = (n: number) => n.toLocaleString('en-PK', { maximumFractionDigits: 2 });

/** PKR amounts the way Pakistani buyers read them: Thousand, Lakh, Crore, Arab. */
export function formatPrice(value: number | string | null | undefined): string {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 'PKR —';
    if (n >= 1e9) return `PKR ${trim(n / 1e9)} Arab`;
    if (n >= 1e7) return `PKR ${trim(n / 1e7)} Crore`;
    if (n >= 1e5) return `PKR ${trim(n / 1e5)} Lakh`;
    return `PKR ${trim(n)}`;
}

export const formatFullPrice = (value: number) => `PKR ${Number(value || 0).toLocaleString('en-PK')}`;

export const priceSuffix = (p: Pick<Property, 'purpose' | 'price_period'>) =>
    p.purpose === 'Rent' ? `/${(p.price_period || 'month').toLowerCase()}` : '';

export const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-PK', { year: 'numeric', month: 'short', day: 'numeric' });

export function timeAgo(iso: string): string {
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
    if (days < 1) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 30) return `${days} days ago`;
    if (days < 365) return `${Math.floor(days / 30)} mo ago`;
    return `${Math.floor(days / 365)} yr ago`;
}

export const locationLine = (p: Pick<Property, 'city' | 'area' | 'society' | 'block'>) =>
    [p.block, p.society, p.area, p.city].filter(Boolean).join(', ');

export const sortedImages = (images: PropertyImage[] | undefined) =>
    [...(images ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);

export const primaryImage = (p: Property) => sortedImages(p.property_images)[0]?.image_url;

/** wa.me needs the international form: 0300-1234567 -> 923001234567 */
export function whatsappNumber(phone: string): string {
    let digits = phone.replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    else if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
    else if (digits.length === 10 && digits.startsWith('3')) digits = `92${digits}`;
    return digits;
}

export const isValidPhone = (phone: string) => {
    const n = phone.replace(/\D/g, '').length;
    return n >= 10 && n <= 14 && /^[+\d\s()-]+$/.test(phone.trim());
};

// 1 Marla = 225 sq. ft. (the figure used by most housing societies)
export const SQFT_PER_UNIT: Record<string, number> = {
    Marla: 225,
    Kanal: 4500,
    'Sq. Ft.': 1,
    'Sq. Yd.': 9,
};

export const convertArea = (value: number, from: string, to: string) =>
    (value * SQFT_PER_UNIT[from]) / SQFT_PER_UNIT[to];

export function monthlyInstallment(principal: number, annualRatePct: number, years: number): number {
    const months = years * 12;
    if (principal <= 0 || months <= 0) return 0;
    const r = annualRatePct / 100 / 12;
    if (r === 0) return principal / months;
    const f = Math.pow(1 + r, months);
    return (principal * r * f) / (f - 1);
}
