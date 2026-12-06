import { useEffect, useState } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import { Phone, MessageCircle, MapPin, CalendarDays } from 'lucide-react';
import SEO from '../components/SEO';
import { PropertyCard } from '../components/PropertyCard';
import { Reviews } from '../components/Reviews';
import { AgencyBadge } from '../components/AgencyBadge';
import { Avatar, EmptyState, Spinner } from '../components/ui/bits';
import { supabase } from '../lib/supabase';
import { CARD_SELECT } from '../lib/hooks';
import { whatsappNumber } from '../lib/format';
import { PUBLIC_PROFILE_COLUMNS, type Property, type PublicProfileData } from '../lib/types';

export default function PublicProfile() {
    const { id } = useParams();
    const [profile, setProfile] = useState<PublicProfileData | null>(null);
    const [properties, setProperties] = useState<Property[]>([]);
    const [loading, setLoading] = useState(true);
    const [purpose, setPurpose] = useState('');
    const { hash } = useLocation();

    useEffect(() => {
        // Reviews load after the page, so scroll once they are there
        if (!loading && hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 600);
    }, [loading, hash]);

    useEffect(() => {
        setLoading(true);
        Promise.all([
            supabase.from('profiles').select(PUBLIC_PROFILE_COLUMNS).eq('id', id).maybeSingle(),
            supabase.from('properties').select(CARD_SELECT).eq('owner_id', id).eq('status', 'approved').order('created_at', { ascending: false }),
        ]).then(([p, list]) => {
            setProfile(p.data as PublicProfileData | null);
            setProperties((list.data ?? []) as Property[]);
            setLoading(false);
        });
    }, [id]);

    if (loading) return <Spinner label="Loading profile…" />;
    if (!profile) return <div className="container-x py-16"><EmptyState title="User not found" action={<Link to="/agents" className="btn-primary">Browse agents</Link>} /></div>;

    const shown = purpose ? properties.filter(p => p.purpose === purpose) : properties;

    return (
        <div className="container-x py-8">
            <SEO title={profile.full_name || 'Profile'} description={`Properties listed by ${profile.full_name || 'this user'} on Zameengar.`} url={`https://zameengar.com/users/${profile.id}`} />
            <div className="card flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:text-left">
                <Avatar name={profile.full_name} url={profile.avatar_url} className="h-24 w-24 text-4xl" />
                <div className="flex-1">
                    <h1 className="text-2xl font-extrabold">{profile.full_name || 'Anonymous user'}</h1>
                    <AgencyBadge profileId={profile.id} />
                    {profile.account_type && profile.account_type !== 'user' && <span className="badge mt-1 bg-brand-100 text-brand-800">{profile.account_type}</span>}
                    <div className="mt-2 flex flex-wrap justify-center gap-4 text-sm text-slate-500 sm:justify-start">
                        <span className="flex items-center gap-1"><CalendarDays className="h-4 w-4" /> Member since {new Date(profile.created_at).getFullYear()}</span>
                        {profile.city && <span className="flex items-center gap-1"><MapPin className="h-4 w-4" /> {profile.city}</span>}
                    </div>
                    {profile.bio && <p className="mt-3 max-w-2xl text-sm">{profile.bio}</p>}
                </div>
                {profile.phone && (
                    <div className="flex gap-2">
                        <a href={`tel:${profile.phone}`} className="btn-primary"><Phone className="h-4 w-4" /> Call</a>
                        <a href={`https://wa.me/${whatsappNumber(profile.phone)}`} target="_blank" rel="noopener noreferrer" className="btn bg-[#25D366] text-white"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
                    </div>
                )}
            </div>

            <div className="mb-5 mt-8 flex flex-wrap items-center justify-between gap-3">
                <h2 className="section-title">Listings ({shown.length})</h2>
                <div className="flex gap-2">
                    {[['', 'All'], ['Sale', 'For sale'], ['Rent', 'For rent']].map(([v, l]) => (
                        <button key={l} onClick={() => setPurpose(v)} className={purpose === v ? 'chip-on' : 'chip-off'}>{l}</button>
                    ))}
                </div>
            </div>
            {shown.length === 0 ? <EmptyState title="No active listings" /> : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{shown.map(p => <PropertyCard key={p.id} property={p} />)}</div>
            )}

            <Reviews key={profile.id} profileId={profile.id} />
        </div>
    );
}
