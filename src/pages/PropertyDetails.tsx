import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { MapPin, CheckCircle2, Flag, Heart, Pencil, Trash2, Share2, Copy, Printer, GitCompareArrows, BadgeCheck, Eye, BedDouble, Bath, Ruler, Home as HomeIcon, MessageCircle, CheckSquare, XSquare } from 'lucide-react';
import SEO from '../components/SEO';
import { Gallery } from '../components/Gallery';
import { ContactButtons } from '../components/ContactButtons';
import { can } from '../lib/roles';
import { AgencyBadge } from '../components/AgencyBadge';
import { RatingSummary } from '../components/Reviews';
import { trackEvent, useCustomFields } from '../lib/features';
import { LoanCalculator } from '../components/LoanCalculator';
import { PropertyCard, useCompare } from '../components/PropertyCard';
import { Avatar, EmptyState, Spinner } from '../components/ui/bits';
import { Modal } from '../components/ui/Modal';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useFavorites } from '../contexts/FavoritesContext';
import { useUI } from '../contexts/UIContext';
import { REPORT_REASONS } from '../lib/constants';
import { convertArea, formatDate, formatFullPrice, formatPrice, isValidPhone, locationLine, priceSuffix, sortedImages } from '../lib/format';
import { averagePerMarla, CARD_SELECT, useMarket } from '../lib/hooks';
import { RECENT_KEY, writeList } from '../lib/localStore';
import { deleteProperty } from '../lib/properties';
import { PUBLIC_PROFILE_COLUMNS, type Property, type PublicProfileData } from '../lib/types';

const SECTIONS = [['overview', 'Overview'], ['description', 'Description'], ['amenities', 'Amenities'], ['finance', 'Home Finance'], ['trends', 'Price Index']];

function PriceTrend({ property }: { property: Property }) {
    const { rows } = useMarket();
    const comparable = rows.filter(r => r.city === property.city && r.property_type === property.property_type && r.purpose === property.purpose);
    const average = averagePerMarla(comparable);
    const marla = convertArea(property.area_value, property.area_unit, 'Marla');
    const mine = marla > 0 ? property.price / marla : null;

    if (!average || !mine || comparable.length < 2) {
        return <p className="text-sm text-slate-500">Not enough comparable listings in {property.city} yet to show a price comparison.</p>;
    }
    const diff = Math.round(((mine - average) / average) * 100);
    return (
        <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-4">
                <div className="text-xs font-bold uppercase text-slate-400">This property / Marla</div>
                <div className="mt-1 text-xl font-extrabold text-ink">{formatPrice(Math.round(mine))}</div>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
                <div className="text-xs font-bold uppercase text-slate-400">Average / Marla</div>
                <div className="mt-1 text-xl font-extrabold text-ink">{formatPrice(Math.round(average))}</div>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
                <div className="text-xs font-bold uppercase text-slate-400">Compared to average</div>
                <div className={`mt-1 text-xl font-extrabold ${diff > 0 ? 'text-accent-600' : 'text-brand-700'}`}>
                    {diff === 0 ? 'At average' : `${Math.abs(diff)}% ${diff > 0 ? 'above' : 'below'}`}
                </div>
            </div>
            <p className="text-xs text-slate-400 sm:col-span-3">Based on {comparable.length} active {property.property_type.toLowerCase()} listings for {property.purpose.toLowerCase()} in {property.city}. Asking prices, not sale prices.</p>
        </div>
    );
}

function InquiryForm({ property }: { property: Property }) {
    const { profile } = useAuth();
    const { toast } = useUI();
    const { pathname } = useLocation();
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);

    useEffect(() => {
        setName(profile?.full_name ?? '');
        setPhone(profile?.phone ?? '');
        setMessage(`I am interested in "${property.title}". Please share more details.`);
    }, [profile, property.id, property.title]);

    if (!profile) {
        return (
            <div className="rounded-xl bg-slate-50 p-4 text-center text-sm">
                <p className="text-slate-500">Log in to send a message to the advertiser.</p>
                <Link to={`/login?redirect=${encodeURIComponent(`${pathname}#contact`)}`} className="btn-dark mt-3 w-full">Log in to message</Link>
            </div>
        );
    }
    if (profile.id === property.owner_id) {
        return <div className="rounded-xl bg-brand-50 p-4 text-center text-sm text-brand-800"><b>This is your listing.</b><br />Buyers’ messages arrive in your dashboard under Inquiries.</div>;
    }
    if (profile.status === 'suspended') {
        return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">Your account is suspended, so you cannot send inquiries.</div>;
    }

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isValidPhone(phone)) return toast('Please enter a valid phone number.', 'error');
        setSending(true);
        const { error } = await supabase.from('inquiries').insert({
            property_id: property.id,
            sender_id: profile.id,
            receiver_id: property.owner_id,
            name: name.trim(),
            email: profile.email,
            phone: phone.trim(),
            message: message.trim(),
        });
        setSending(false);
        if (error) toast(`Could not send your message: ${error.message}`, 'error');
        else {
            toast('Message sent. You can track it under Inquiries → Sent.');
            setMessage('');
        }
    };

    return (
        <form onSubmit={submit} className="space-y-3">
            <input className="input" required placeholder="Your name" aria-label="Your name" value={name} onChange={e => setName(e.target.value)} />
            <input className="input" required type="tel" placeholder="Phone (03xx-xxxxxxx)" aria-label="Your phone" value={phone} onChange={e => setPhone(e.target.value)} />
            <textarea className="input" required rows={4} aria-label="Message" placeholder="Your message" value={message} onChange={e => setMessage(e.target.value)} />
            <button type="submit" disabled={sending} className="btn-dark w-full">{sending ? 'Sending…' : 'Send message'}</button>
        </form>
    );
}

function ReportModal({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
    const { profile } = useAuth();
    const { toast } = useUI();
    const [reason, setReason] = useState(REPORT_REASONS[0]);
    const [description, setDescription] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!profile) return;
        setBusy(true);
        const { error } = await supabase.from('property_reports').insert({
            property_id: propertyId, reported_by: profile.id, reason, description, status: 'reviewing',
        });
        setBusy(false);
        if (error) return toast(`Could not submit report: ${error.message}`, 'error');
        toast('Report submitted. Our team will review it.');
        onClose();
    };

    return (
        <Modal title="Report this property" onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <label className="block"><span className="label">Reason</span>
                    <select className="input" value={reason} onChange={e => setReason(e.target.value)}>
                        {REPORT_REASONS.map(r => <option key={r}>{r}</option>)}
                    </select>
                </label>
                <label className="block"><span className="label">Details (optional)</span>
                    <textarea className="input" rows={3} value={description} onChange={e => setDescription(e.target.value)} />
                </label>
                <div className="flex justify-end gap-2">
                    <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
                    <button type="submit" disabled={busy} className="btn-danger">{busy ? 'Submitting…' : 'Submit report'}</button>
                </div>
            </form>
        </Modal>
    );
}

export default function PropertyDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { hash, pathname } = useLocation();
    const { profile } = useAuth();
    const { toast, confirm, prompt } = useUI();
    const { isFavorite, toggleFavorite } = useFavorites();
    const compare = useCompare();
    const customFields = useCustomFields();

    const [property, setProperty] = useState<Property | null>(null);
    const [owner, setOwner] = useState<PublicProfileData | null>(null);
    const [similar, setSimilar] = useState<Property[]>([]);
    const [loading, setLoading] = useState(true);
    const [reporting, setReporting] = useState(false);

    const load = useCallback(async () => {
        const { data } = await supabase.from('properties')
            .select('*, property_images(image_url, is_primary, sort_order), property_features(feature_name)')
            .eq('id', id).maybeSingle();
        setProperty(data as Property | null);
        if (data) {
            const [ownerRes, similarRes] = await Promise.all([
                supabase.from('profiles').select(PUBLIC_PROFILE_COLUMNS).eq('id', data.owner_id).maybeSingle(),
                supabase.from('properties').select(CARD_SELECT).eq('status', 'approved')
                    .eq('city', data.city).eq('purpose', data.purpose).neq('id', data.id)
                    .order('is_featured', { ascending: false }).limit(4),
            ]);
            setOwner(ownerRes.data as PublicProfileData | null);
            setSimilar((similarRes.data ?? []) as Property[]);
        }
        setLoading(false);
    }, [id]);

    useEffect(() => {
        setLoading(true);
        load();
    }, [load]);

    const approvedId = property?.status === 'approved' ? property.id : null;
    useEffect(() => {
        if (!approvedId) return;
        writeList<string>(RECENT_KEY, list => [approvedId, ...list.filter(i => i !== approvedId)].slice(0, 12));
        // Count one view per visit; ignored until the database migration adds the function
        const seen = `zg:viewed:${approvedId}`;
        if (!sessionStorage.getItem(seen)) {
            sessionStorage.setItem(seen, '1');
            trackEvent(approvedId, 'view');
        }
    }, [approvedId]);

    useEffect(() => {
        if (!loading && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    }, [loading, hash]);

    if (loading || (property && property.id !== id)) return <Spinner label="Loading property…" />;
    if (!property) {
        return (
            <div className="container-x py-16">
                <EmptyState title="Property not found" text="It may have been sold, removed or is still awaiting approval."
                    action={<Link to="/properties" className="btn-primary">Browse properties</Link>} />
            </div>
        );
    }

    const images = sortedImages(property.property_images).map(i => i.image_url);
    const url = `${window.location.origin}${pathname}`;
    const shareText = `Check out this property on Zameengar: ${property.title} — ${formatPrice(property.price)} in ${property.city}`;
    const saved = isFavorite(property.id);
    const isAdmin = can(profile, 'listings');

    const details: [string, React.ReactNode][] = ([
        ['Ad ID', property.ad_id ? `#${property.ad_id}` : null],
        ['Type', property.property_type],
        ['Purpose', `For ${property.purpose}`],
        ['Price', formatFullPrice(property.price)],
        ['Area', `${property.area_value} ${property.area_unit}`],
        ['Bedrooms', property.bedrooms || null],
        ['Bathrooms', property.bathrooms || null],
        ['Floors', property.floors],
        ['Parking spaces', property.parking_spaces],
        ['Year built', property.year_built],
        ['Furnished', property.furnished == null ? null : property.furnished ? 'Yes' : 'No'],
        ['Society', property.society],
        ['Block / Sector', property.block],
        ['Area / Locality', property.area],
        ['Address', property.address],
        ['City', property.city],
        ['Added', formatDate(property.created_at)],
        ...customFields.map(c => [c.name, property.custom_values?.[c.id]]),
    ] as [string, React.ReactNode][]).filter(([, v]) => v !== null && v !== undefined && v !== '');

    const share = async () => {
        if (navigator.share) {
            try { await navigator.share({ title: property.title, text: shareText, url }); } catch { /* cancelled */ }
        } else copy();
    };
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            toast('Link copied.');
        } catch {
            toast('Could not copy the link.', 'error');
        }
    };

    const setStatus = async (status: string, rejection_reason: string | null = null) => {
        const { error } = await supabase.from('properties').update({ status, rejection_reason }).eq('id', property.id);
        if (error) return toast(error.message, 'error');
        toast(`Property ${status}.`);
        load();
    };
    const claim = async () => {
        if (!profile) return navigate(`/login?redirect=${encodeURIComponent(pathname)}`);
        const message = await prompt({ title: 'Claim this listing', message: 'Is this your property but posted by someone else? Tell us how we can verify that.', input: { label: 'Your proof / message' }, confirmLabel: 'Send claim' });
        if (message === null) return;
        if (message.trim().length < 10) return toast('Please write at least 10 characters.', 'error');
        const { error } = await supabase.from('listing_claims').insert({ property_id: property.id, user_id: profile.id, message: message.trim() });
        toast(!error ? 'Claim sent. Our team will contact you.' : error.code === '23505' ? 'You have already claimed this listing.' : 'Could not send the claim right now.', error ? 'error' : 'success');
    };
    const reject = async () => {
        const reason = await prompt({ title: 'Reject listing', input: { label: 'Reason shown to the owner' }, confirmLabel: 'Reject', danger: true });
        if (reason !== null) setStatus('rejected', reason.trim() || 'Does not meet listing requirements');
    };
    const remove = async () => {
        if (!(await confirm({ title: 'Delete property?', message: 'This permanently removes the listing and its photos.', confirmLabel: 'Delete', danger: true }))) return;
        try {
            await deleteProperty(property.id);
            toast('Property deleted.');
            navigate('/admin/properties');
        } catch (e) {
            toast((e as Error).message, 'error');
        }
    };

    return (
        <div className="container-x py-6 pb-24 lg:pb-6">
            <SEO
                title={property.title}
                description={property.description?.slice(0, 150) || `${property.property_type} for ${property.purpose} in ${property.city}.`}
                url={`https://zameengar.com/properties/${property.id}`}
                image={images[0]}
            />

            <nav className="no-print mb-4 text-xs font-semibold text-slate-400" aria-label="Breadcrumb">
                <Link to="/" className="hover:text-brand-700">Home</Link> / <Link to={`/properties?city=${encodeURIComponent(property.city)}`} className="hover:text-brand-700">{property.city}</Link> / <Link to={`/properties?city=${encodeURIComponent(property.city)}&type=${property.property_type}`} className="hover:text-brand-700">{property.property_type}</Link>
            </nav>

            {property.status !== 'approved' && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-300 bg-accent-50 p-4 text-sm">
                    <div>
                        <b className="uppercase">Status: {property.status}</b>
                        <span className="ml-2 text-slate-600">{property.rejection_reason || 'This listing is not publicly visible.'}</span>
                    </div>
                    {isAdmin && (
                        <div className="flex gap-2">
                            <button onClick={() => setStatus('approved')} className="btn-primary btn-sm"><CheckSquare className="h-4 w-4" /> Approve</button>
                            {property.status !== 'rejected' && <button onClick={reject} className="btn-danger btn-sm"><XSquare className="h-4 w-4" /> Reject</button>}
                        </div>
                    )}
                </div>
            )}

            <Gallery images={images} title={property.title} />

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-6">
                    <div className="card p-5 sm:p-6">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="badge bg-ink text-white">For {property.purpose}</span>
                            {property.is_featured && <span className="badge bg-accent-400 text-ink">Featured</span>}
                            {property.is_verified && <span className="badge bg-brand-100 text-brand-800"><BadgeCheck className="h-3.5 w-3.5" /> Verified</span>}
                            {!!property.views_count && <span className="ml-auto flex items-center gap-1 text-xs text-slate-400"><Eye className="h-4 w-4" /> {property.views_count} views</span>}
                        </div>
                        <div className="mt-3 text-3xl font-extrabold text-brand-800">
                            {formatPrice(property.price)}<span className="text-base text-slate-400">{priceSuffix(property)}</span>
                        </div>
                        <h1 className="mt-2 text-xl font-bold sm:text-2xl">{property.title}</h1>
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><MapPin className="h-4 w-4" /> {locationLine(property)}</p>

                        <div className="mt-4 flex flex-wrap gap-3">
                            {[
                                property.bedrooms ? { icon: BedDouble, text: `${property.bedrooms} Beds` } : null,
                                property.bathrooms ? { icon: Bath, text: `${property.bathrooms} Baths` } : null,
                                { icon: Ruler, text: `${property.area_value} ${property.area_unit}` },
                                { icon: HomeIcon, text: property.property_type },
                            ].map(item => item && (
                                <span key={item.text} className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-sm font-bold">
                                    <item.icon className="h-5 w-5 text-brand-600" /> {item.text}
                                </span>
                            ))}
                        </div>

                        <div className="no-print mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                            <button onClick={() => toggleFavorite(property.id)} aria-pressed={saved} className={`btn-outline btn-sm ${saved ? '!border-red-200 !bg-red-50 !text-red-600' : ''}`}>
                                <Heart className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} /> {saved ? 'Saved' : 'Save'}
                            </button>
                            <button onClick={() => compare.toggle(property.id)} aria-pressed={compare.ids.includes(property.id)} className="btn-outline btn-sm">
                                <GitCompareArrows className="h-4 w-4" /> {compare.ids.includes(property.id) ? 'Added to compare' : 'Compare'}
                            </button>
                            <a className="btn-outline btn-sm" target="_blank" rel="noopener noreferrer" href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareText}\n${url}`)}`}>
                                <MessageCircle className="h-4 w-4 text-[#25D366]" /> WhatsApp
                            </a>
                            <a className="btn-outline btn-sm" target="_blank" rel="noopener noreferrer" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}>
                                <Share2 className="h-4 w-4 text-[#1877F2]" /> Facebook
                            </a>
                            <button onClick={share} className="btn-outline btn-sm"><Share2 className="h-4 w-4" /> Share</button>
                            <button onClick={copy} className="btn-outline btn-sm"><Copy className="h-4 w-4" /> Copy link</button>
                            <button onClick={() => window.print()} className="btn-outline btn-sm"><Printer className="h-4 w-4" /> Print</button>
                            <button onClick={() => {
                                if (profile) setReporting(true);
                                else {
                                    toast('Please log in to report a listing.', 'info');
                                    navigate(`/login?redirect=${encodeURIComponent(pathname)}`);
                                }
                            }} className="btn-ghost btn-sm"><Flag className="h-4 w-4" /> Report</button>
                            {!isAdmin && profile?.id !== property.owner_id && property.status === 'approved' && (
                                <button onClick={claim} className="btn-ghost btn-sm">Claim listing</button>
                            )}
                            {isAdmin && (
                                <>
                                    <Link to={`/admin/properties/edit/${property.id}`} className="btn-ghost btn-sm text-blue-600"><Pencil className="h-4 w-4" /> Edit</Link>
                                    <button onClick={remove} className="btn-ghost btn-sm text-red-600"><Trash2 className="h-4 w-4" /> Delete</button>
                                </>
                            )}
                        </div>
                    </div>

                    <nav className="no-print sticky top-16 z-20 lg:top-[113px] flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-card">
                        {SECTIONS.filter(([key]) => key !== 'finance' || property.purpose === 'Sale').map(([key, label]) => (
                            <button key={key} onClick={() => document.getElementById(key)?.scrollIntoView()}
                                className="shrink-0 rounded-xl px-4 py-2 text-sm font-bold text-slate-500 hover:bg-brand-50 hover:text-brand-800">{label}</button>
                        ))}
                    </nav>

                    <section id="overview" className="card scroll-mt-36 lg:scroll-mt-48 p-5 sm:p-6">
                        <h2 className="mb-4 text-xl font-extrabold">Overview</h2>
                        <dl className="grid gap-x-8 sm:grid-cols-2">
                            {details.map(([label, value]) => (
                                <div key={label} className="flex justify-between gap-4 border-b border-slate-100 py-2.5 text-sm">
                                    <dt className="text-slate-500">{label}</dt>
                                    <dd className="text-right font-bold text-ink">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>

                    <section id="description" className="card scroll-mt-36 lg:scroll-mt-48 p-5 sm:p-6">
                        <h2 className="mb-3 text-xl font-extrabold">Description</h2>
                        <p className="whitespace-pre-line break-words leading-relaxed">{property.description || 'No description provided by the advertiser.'}</p>
                    </section>

                    <section id="amenities" className="card scroll-mt-36 lg:scroll-mt-48 p-5 sm:p-6">
                        <h2 className="mb-4 text-xl font-extrabold">Amenities</h2>
                        {property.property_features?.length ? (
                            <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                                {property.property_features.map(f => (
                                    <li key={f.feature_name} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm font-semibold">
                                        <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600" /> {f.feature_name}
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="text-sm text-slate-500">No amenities listed.</p>}
                    </section>

                    {property.purpose === 'Sale' && (
                        <section id="finance" className="no-print card scroll-mt-36 lg:scroll-mt-48 p-5 sm:p-6">
                            <h2 className="mb-4 text-xl font-extrabold">Home Finance Calculator</h2>
                            <LoanCalculator key={property.id} price={property.price} />
                        </section>
                    )}

                    <section id="trends" className="card scroll-mt-36 lg:scroll-mt-48 p-5 sm:p-6">
                        <h2 className="mb-4 text-xl font-extrabold">Price Index</h2>
                        <PriceTrend property={property} />
                    </section>
                </div>

                <aside id="contact" className="no-print scroll-mt-24">
                    <div className="card space-y-4 p-5 lg:sticky lg:top-32">
                        {owner && (
                            <>
                                <Link to={`/users/${owner.id}`} className="flex items-center gap-3 rounded-xl p-1 hover:bg-slate-50">
                                    <Avatar name={owner.full_name} url={owner.avatar_url} />
                                    <div>
                                        <div className="font-extrabold text-ink">{owner.full_name || 'Advertiser'}</div>
                                        <div className="text-xs text-slate-500">
                                            <span className="capitalize">{property.listed_by_type || 'owner'}</span> · Member since {new Date(owner.created_at).getFullYear()}
                                        </div>
                                    </div>
                                </Link>
                                <AgencyBadge profileId={owner.id} />
                                <RatingSummary profileId={owner.id} />
                                {owner.phone && <div className="flex gap-2"><ContactButtons phone={owner.phone} property={property} size="md" /></div>}
                            </>
                        )}
                        <InquiryForm property={property} />
                        <p className="text-xs text-slate-400">Never send money before visiting the property and verifying ownership documents.</p>
                    </div>
                </aside>
            </div>


            {similar.length > 0 && (
                <section className="no-print mt-12">
                    <h2 className="section-title mb-5">Similar properties in {property.city}</h2>
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        {similar.map(p => <PropertyCard key={p.id} property={p} />)}
                    </div>
                </section>
            )}

            {owner?.phone && profile?.id !== property.owner_id && (
                <div className="no-print fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-slate-200 bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
                    <ContactButtons phone={owner.phone} property={property} size="md" />
                    <button onClick={() => document.getElementById('contact')?.scrollIntoView()} className="btn-outline flex-1">Message</button>
                </div>
            )}

            {reporting && <ReportModal propertyId={property.id} onClose={() => setReporting(false)} />}
        </div>
    );
}
