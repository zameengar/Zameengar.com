import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Home, Clock, Flag, CheckCircle2, MessageSquare } from 'lucide-react';
import { PageHeader, StatCard } from '../../components/ui/bits';
import { supabase } from '../../lib/supabase';
import { countBy } from '../../lib/hooks';
import { formatPrice, timeAgo } from '../../lib/format';

interface Row {
    id: string;
    title: string;
    city: string;
    price: number;
    status: string;
    created_at: string;
    owner: { full_name: string | null } | null;
}

function Bars({ title, data }: { title: string; data: Record<string, number> }) {
    const rows = Object.entries(data).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const max = Math.max(1, ...rows.map(r => r[1]));
    return (
        <div className="card p-5">
            <h2 className="mb-4 text-lg font-extrabold">{title}</h2>
            {!rows.length && <p className="text-sm text-slate-400">No data yet.</p>}
            <div className="space-y-3">
                {rows.map(([label, value]) => (
                    <div key={label} className="grid grid-cols-[100px_1fr_32px] items-center gap-3 text-sm">
                        <span className="truncate capitalize">{label}</span>
                        <span className="h-2.5 rounded-full bg-slate-100"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${(value / max) * 100}%` }} /></span>
                        <span className="text-right font-bold">{value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default function AdminDashboard() {
    const [rows, setRows] = useState<Row[] | null>(null);
    const [counts, setCounts] = useState({ users: 0, reports: 0, inquiries: 0 });

    useEffect(() => {
        Promise.all([
            supabase.from('properties').select('id, title, city, price, status, created_at, owner:profiles!properties_owner_id_fkey(full_name)').order('created_at', { ascending: false }),
            supabase.from('profiles').select('id', { count: 'exact', head: true }),
            supabase.from('property_reports').select('id', { count: 'exact', head: true }).eq('status', 'reviewing'),
            supabase.from('inquiries').select('id', { count: 'exact', head: true }),
        ]).then(([props, users, reports, inquiries]) => {
            setRows((props.data ?? []) as unknown as Row[]);
            setCounts({ users: users.count ?? 0, reports: reports.count ?? 0, inquiries: inquiries.count ?? 0 });
        });
    }, []);

    const count = (status: string) => rows?.filter(r => r.status === status).length ?? 0;
    const pending = rows?.filter(r => r.status === 'pending') ?? [];

    return (
        <>
            <PageHeader title="Admin overview" text="Live platform statistics." />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <StatCard label="Users" icon={Users} value={counts.users} />
                <StatCard label="Properties" icon={Home} value={rows?.length ?? '…'} hint={`${count('sold')} sold · ${count('rejected')} rejected`} />
                <StatCard label="Live listings" icon={CheckCircle2} value={count('approved')} />
                <StatCard label="Pending approval" icon={Clock} value={count('pending')} hint={<Link to="/admin/properties/pending" className="text-brand-700 underline">Review now</Link>} />
                <StatCard label="Open reports" icon={Flag} value={counts.reports} hint={<Link to="/admin/reports" className="text-brand-700 underline">View reports</Link>} />
                <StatCard label="Inquiries sent" icon={MessageSquare} value={counts.inquiries} />
            </div>

            <div className="mt-6 grid gap-5 lg:grid-cols-2">
                <Bars title="Listings by city" data={countBy(rows ?? [], r => r.city)} />
                <Bars title="Listings by status" data={countBy(rows ?? [], r => r.status)} />
            </div>

            <div className="card mt-6 p-5">
                <h2 className="mb-2 text-lg font-extrabold">Awaiting approval</h2>
                {!pending.length ? <p className="py-3 text-sm text-slate-500">Nothing is waiting for review.</p> : (
                    <ul className="divide-y divide-slate-100">
                        {pending.slice(0, 6).map(p => (
                            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                                <div className="min-w-0">
                                    <div className="truncate font-bold text-ink">{p.title}</div>
                                    <div className="text-xs text-slate-500">{p.owner?.full_name || 'Unknown'} · {p.city} · {formatPrice(p.price)} · {timeAgo(p.created_at)}</div>
                                </div>
                                <Link to={`/properties/${p.id}`} className="btn-primary btn-sm">Review</Link>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </>
    );
}
