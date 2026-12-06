import React from 'react';
import { Loader2, SearchX } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { PropertyStatus } from '../../lib/types';

export const Spinner = ({ label = 'Loading…' }: { label?: string }) => (
    <div className="flex items-center justify-center gap-3 py-20 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-brand-600" /> {label}
    </div>
);

export function EmptyState({ icon: Icon = SearchX, title, text, action }: {
    icon?: LucideIcon; title: string; text?: string; action?: React.ReactNode;
}) {
    return (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
            <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Icon className="h-7 w-7" /></span>
            <h3 className="text-lg font-bold">{title}</h3>
            {text && <p className="mt-1 max-w-md text-sm text-slate-500">{text}</p>}
            {action && <div className="mt-5">{action}</div>}
        </div>
    );
}

export const CardSkeletons = ({ count = 6 }: { count?: number }) => (
    <>
        {Array.from({ length: count }, (_, i) => (
            <div key={i} className="card animate-pulse overflow-hidden">
                <div className="aspect-[4/3] bg-slate-200" />
                <div className="space-y-3 p-4">
                    <div className="h-5 w-1/2 rounded bg-slate-200" />
                    <div className="h-4 w-3/4 rounded bg-slate-100" />
                    <div className="h-4 w-1/3 rounded bg-slate-100" />
                </div>
            </div>
        ))}
    </>
);

const STATUS_STYLES: Record<string, string> = {
    approved: 'bg-brand-100 text-brand-800',
    pending: 'bg-accent-100 text-accent-600',
    rejected: 'bg-red-100 text-red-700',
    sold: 'bg-slate-200 text-slate-700',
    active: 'bg-brand-100 text-brand-800',
    suspended: 'bg-red-100 text-red-700',
    resolved: 'bg-brand-100 text-brand-800',
    reviewing: 'bg-accent-100 text-accent-600',
    new: 'bg-blue-100 text-blue-700',
    read: 'bg-slate-100 text-slate-600',
    replied: 'bg-brand-100 text-brand-800',
};

export const StatusBadge = ({ status }: { status: PropertyStatus | string }) => (
    <span className={`badge ${STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-600'}`}>{status}</span>
);

export function PageHeader({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) {
    return (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
                <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
                {text && <p className="mt-1 text-sm text-slate-500">{text}</p>}
            </div>
            {action}
        </div>
    );
}

export function StatCard({ label, value, icon: Icon, hint }: { label: string; value: React.ReactNode; icon: LucideIcon; hint?: React.ReactNode }) {
    return (
        <div className="card p-5">
            <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-500">{label}</span>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></span>
            </div>
            <div className="mt-2 text-3xl font-extrabold text-ink">{value}</div>
            {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
        </div>
    );
}

export function Avatar({ name, url, className = 'h-12 w-12 text-lg' }: { name?: string | null; url?: string | null; className?: string }) {
    return (
        <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 font-bold text-brand-800 ${className}`}>
            {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : name?.[0]?.toUpperCase() || 'U'}
        </span>
    );
}
