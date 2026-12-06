import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, MapPin, Phone, Search } from 'lucide-react';
import SEO from '../components/SEO';
import { Avatar, EmptyState, Spinner } from '../components/ui/bits';
import { supabase } from '../lib/supabase';
import { countBy } from '../lib/hooks';
import { PUBLIC_PROFILE_COLUMNS, type PublicProfileData } from '../lib/types';

export default function Agents() {
    const [agents, setAgents] = useState<PublicProfileData[] | null>(null);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [type, setType] = useState('');
    const [query, setQuery] = useState('');

    useEffect(() => {
        Promise.all([
            supabase.from('profiles').select(PUBLIC_PROFILE_COLUMNS).in('account_type', ['dealer', 'agency']).order('full_name'),
            supabase.from('properties').select('owner_id').eq('status', 'approved').limit(1000),
        ]).then(([a, p]) => {
            setAgents((a.data ?? []) as PublicProfileData[]);
            setCounts(countBy(p.data ?? [], r => r.owner_id as string));
        });
    }, []);

    const needle = query.trim().toLowerCase();
    const shown = (agents ?? [])
        .filter(a => (!type || a.account_type === type) && (!needle || `${a.full_name} ${a.city}`.toLowerCase().includes(needle)))
        .sort((a, b) => (counts[b.id] ?? 0) - (counts[a.id] ?? 0));

    return (
        <div className="container-x py-8">
            <SEO title="Real Estate Agents & Agencies" description="Find property dealers and real estate agencies across Pakistan." url="https://zameengar.com/agents" />
            <h1 className="section-title">Agents & Agencies</h1>
            <p className="mt-1 text-slate-500">Contact property professionals directly.</p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
                <label className="relative min-w-[240px] flex-1">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input className="input !pl-9" placeholder="Search by name or city" aria-label="Search agents" value={query} onChange={e => setQuery(e.target.value)} />
                </label>
                {[['', 'All'], ['dealer', 'Dealers'], ['agency', 'Agencies']].map(([v, l]) => (
                    <button key={l} onClick={() => setType(v)} className={type === v ? 'chip-on' : 'chip-off'}>{l}</button>
                ))}
            </div>

            <div className="mt-6">
                {!agents ? <Spinner /> : shown.length === 0 ? (
                    <EmptyState icon={Users} title="No agents found" text="Dealers and agencies appear here once they register with a business account."
                        action={<Link to="/register" className="btn-primary">Register as an agent</Link>} />
                ) : (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {shown.map(a => (
                            <div key={a.id} className="card p-5">
                                <div className="flex items-center gap-4">
                                    <Avatar name={a.full_name} url={a.avatar_url} className="h-16 w-16 text-2xl" />
                                    <div className="min-w-0">
                                        <h2 className="truncate font-extrabold">{a.full_name || 'Agent'}</h2>
                                        <span className="badge mt-1 bg-brand-100 text-brand-800">{a.account_type}</span>
                                        {a.city && <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" /> {a.city}</p>}
                                    </div>
                                </div>
                                <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-slate-500">{a.bio || 'Property professional on Zameengar.'}</p>
                                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                                    <span className="text-sm font-bold">{counts[a.id] ?? 0} listings</span>
                                    <div className="flex gap-2">
                                        {a.phone && <a href={`tel:${a.phone}`} className="btn-outline btn-sm" aria-label={`Call ${a.full_name}`}><Phone className="h-4 w-4" /></a>}
                                        <Link to={`/users/${a.id}`} className="btn-primary btn-sm">View profile</Link>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
