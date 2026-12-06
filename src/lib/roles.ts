/** Mirrors public.can_manage() in the database, which is what actually enforces it. */
export type Section = 'listings' | 'moderation' | 'content' | 'admin';

export const ROLES = [
    { value: 'user', label: 'User', hint: 'Posts and manages own listings' },
    { value: 'editor', label: 'Content editor', hint: 'Locations, projects, pages, custom fields, subscribers' },
    { value: 'moderator', label: 'Moderator', hint: 'Listings, reports, reviews, claims, messages' },
    { value: 'admin', label: 'Admin', hint: 'Everything' },
];

type Who = { role?: string | null; status?: string | null } | null | undefined;

export const isStaff = (p: Who) => ['admin', 'moderator', 'editor'].includes(p?.role ?? '');

export function can(p: Who, section: Section) {
    if (!p || p.status === 'suspended') return false;
    if (p.role === 'admin') return true;
    if (p.role === 'moderator') return section === 'listings' || section === 'moderation';
    return p.role === 'editor' && section === 'content';
}

export const roleLabel = (role?: string) => ROLES.find(r => r.value === role)?.label ?? 'User';
