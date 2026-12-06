import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Home, Heart, MessageSquare, PlusCircle, Eye } from 'lucide-react';
import { PageHeader, StatCard, StatusBadge } from '../../components/ui/bits';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { formatPrice, timeAgo } from '../../lib/format';
import type { Property } from '../../lib/types';

export default function DashboardOverview() {
    const { profile } = useAuth();
    const [listings, setListings] = useState<Property[] | null>(null);
    const [counts, setCounts] = useState({ favorites: 0, inquiries: 0 });
    const userId = profile?.id;

    useEffect(() => {
        if (!userId) return;
        Promise.all([
            supabase.from('properties').select('*').eq('owner_id', userId).neq('status', 'trashed').order('created_at', { ascending: false }),
            supabase.from('favorites').select('id', { count: 'exact', head: true }).eq('user_id', userId),
            supabase.from('inquiries').select('id', { count: 'exact', head: true }).eq('receiver_id', userId).eq('status', 'new'),
        ]).then(([mine, fav, inq]) => {
            setListings((mine.data ?? []) as Property[]);
            setCounts({ favorites: fav.count ?? 0, inquiries: inq.count ?? 0 });
        });
    }, [userId]);

    const count = (status: string) => listings?.filter(p => p.status === status).length ?? 0;
    const views = listings?.reduce((sum, p) => sum + (p.views_count ?? 0), 0) ?? 0;
    const dash = listings ? undefined : '…';

    return (
        <>
            <PageHeader title={`Welcome back, ${profile?.full_name || 'there'}`} text="A snapshot of your activity."
                action={<Link to="/dashboard/add-property" className="btn-primary"><PlusCircle className="h-4 w-4" /> Add property</Link>} />

            {profile && !profile.phone && (
                <div className="mb-5 rounded-2xl border border-accent-300 bg-accent-50 p-4 text-sm">
                    Add your phone number so buyers can call you. <Link to="/dashboard/profile" className="font-bold text-brand-700 underline">Complete your profile</Link>
                </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="My listings" icon={Home} value={dash ?? listings!.length} hint={`${count('approved')} live · ${count('pending')} pending · ${count('sold')} sold`} />
                <StatCard label="Total views" icon={Eye} value={dash ?? views} hint="Across all your listings" />
                <StatCard label="Saved properties" icon={Heart} value={counts.favorites} hint={<Link to="/dashboard/favorites" className="text-brand-700 underline">View saved</Link>} />
                <StatCard label="New inquiries" icon={MessageSquare} value={counts.inquiries} hint={<Link to="/dashboard/inquiries" className="text-brand-700 underline">Open inbox</Link>} />
            </div>

            <div className="card mt-6 p-5">
                <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-lg font-extrabold">Recent listings</h2>
                    <Link to="/dashboard/properties" className="text-sm font-bold text-brand-700 hover:underline">View all</Link>
                </div>
                {!listings ? <p className="py-4 text-sm text-slate-400">Loading…</p> : !listings.length ? (
                    <p className="py-4 text-sm text-slate-500">You have not listed anything yet.</p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {listings.slice(0, 5).map(p => (
                            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                                <div className="min-w-0">
                                    <Link to={`/properties/${p.id}`} className="block truncate font-bold text-ink hover:text-brand-700">{p.title}</Link>
                                    <div className="text-xs text-slate-500">{formatPrice(p.price)} · {p.city} · {timeAgo(p.created_at)}</div>
                                </div>
                                <StatusBadge status={p.status} />
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </>
    );
}
