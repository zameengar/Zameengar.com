import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Phone, MessageCircle, Database, BarChart3 } from 'lucide-react';
import { EmptyState, PageHeader, Spinner, StatCard } from '../../components/ui/bits';
import { supabase } from '../../lib/supabase';
import { DB_UPDATE_HINT } from '../../lib/features';

interface Stat { property_id: string; title: string; day: string; kind: 'view' | 'call' | 'whatsapp'; total: number }

/** Used by both the member dashboard (own listings) and the admin panel (all listings). */
export default function Analytics() {
    const [days, setDays] = useState(30);
    const [stats, setStats] = useState<Stat[] | null>(null);
    const [missing, setMissing] = useState(false);

    useEffect(() => {
        setStats(null);
        supabase.rpc('listing_stats', { days }).then(({ data, error }) => {
            setMissing(!!error);
            setStats((data ?? []) as Stat[]);
        });
    }, [days]);

    const total = (list: Stat[], kind: Stat['kind']) => list.reduce((sum, s) => sum + (s.kind === kind ? Number(s.total) : 0), 0);

    const timeline = Array.from({ length: days }, (_, i) => {
        const day = new Date(Date.now() - (days - 1 - i) * 86400_000).toISOString().slice(0, 10);
        return { day, views: total(stats?.filter(s => s.day === day) ?? [], 'view') };
    });
    const max = Math.max(1, ...timeline.map(t => t.views));

    const listings = [...new Set(stats?.map(s => s.property_id))].map(id => {
        const own = stats!.filter(s => s.property_id === id);
        return { id, title: own[0].title, views: total(own, 'view'), calls: total(own, 'call'), chats: total(own, 'whatsapp') };
    }).sort((a, b) => b.views - a.views).slice(0, 25);

    return (
        <>
            <PageHeader title="Analytics" text="Views and contact clicks on your listings." action={
                <div className="flex gap-2">
                    {[7, 30, 90].map(d => <button key={d} onClick={() => setDays(d)} className={days === d ? 'chip-on' : 'chip-off'}>{d} days</button>)}
                </div>
            } />
            {!stats ? <Spinner /> : missing ? <EmptyState icon={Database} title="Database update needed" text={DB_UPDATE_HINT} /> : (
                <>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <StatCard label="Views" value={total(stats, 'view')} icon={Eye} />
                        <StatCard label="Call clicks" value={total(stats, 'call')} icon={Phone} />
                        <StatCard label="WhatsApp clicks" value={total(stats, 'whatsapp')} icon={MessageCircle} />
                    </div>
                    <div className="card mt-5 p-5">
                        <h2 className="mb-4 text-lg font-extrabold">Views per day</h2>
                        <div className="flex h-40 items-end gap-px" role="img" aria-label={`Daily views for the last ${days} days, ${total(stats, 'view')} in total`}>
                            {timeline.map(t => (
                                <div key={t.day} title={`${t.day}: ${t.views}`} className="flex-1 rounded-t bg-brand-600" style={{ height: `${Math.max(2, (t.views / max) * 100)}%`, opacity: t.views ? 1 : 0.15 }} />
                            ))}
                        </div>
                        <div className="mt-2 flex justify-between text-xs text-slate-400"><span>{timeline[0].day}</span><span>{timeline[timeline.length - 1].day}</span></div>
                    </div>
                    <div className="mt-5">
                        {!listings.length ? <EmptyState icon={BarChart3} title="No activity yet" text="Numbers appear once visitors open your live listings." /> : (
                            <div className="card overflow-x-auto">
                                <table className="w-full min-w-[480px] text-sm">
                                    <thead className="bg-slate-50"><tr>{['Listing', 'Views', 'Calls', 'WhatsApp'].map(h => <th key={h} className="th">{h}</th>)}</tr></thead>
                                    <tbody>
                                        {listings.map(l => (
                                            <tr key={l.id} className="border-t border-slate-100">
                                                <td className="td max-w-[280px] truncate"><Link to={`/properties/${l.id}`} className="font-bold hover:text-brand-700">{l.title}</Link></td>
                                                <td className="td">{l.views}</td><td className="td">{l.calls}</td><td className="td">{l.chats}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
        </>
    );
}
