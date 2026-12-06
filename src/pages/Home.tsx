import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building, MapPinned, TrendingUp, Calculator, Ruler, HardHat, Users, GitCompareArrows, ShieldCheck, Wallet, Headset } from 'lucide-react';
import SEO from '../components/SEO';
import { SearchPanel } from '../components/SearchPanel';
import { BrowseProperties } from '../components/BrowseProperties';
import { PropertyCard } from '../components/PropertyCard';
import { CardSkeletons, EmptyState } from '../components/ui/bits';
import { supabase } from '../lib/supabase';
import { CARD_SELECT, countBy, useCities, useMarket, usePropertiesByIds } from '../lib/hooks';
import { RECENT_KEY, useLocalList } from '../lib/localStore';
import type { Property } from '../lib/types';
import { useSettings } from '../lib/features';

const HERO = 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&q=65';

const TOOLS = [
    { to: '/projects', icon: Building, title: 'New Projects', text: 'Latest housing and commercial projects' },
    { to: '/area-guides', icon: MapPinned, title: 'Area Guides', text: 'Know a city and its societies' },
    { to: '/price-index', icon: TrendingUp, title: 'Price Index', text: 'Average prices from live listings' },
    { to: '/tools?tool=loan', icon: Calculator, title: 'Home Loan', text: 'Estimate your monthly installment' },
    { to: '/tools?tool=area', icon: Ruler, title: 'Area Converter', text: 'Marla, Kanal, Sq. Ft. and more' },
    { to: '/tools?tool=construction', icon: HardHat, title: 'Construction Cost', text: 'Budget your build' },
    { to: '/agents', icon: Users, title: 'Agents', text: 'Find dealers and agencies' },
    { to: '/compare', icon: GitCompareArrows, title: 'Compare', text: 'Properties side by side' },
];

function Section({ title, text, link, children }: { title: string; text?: string; link?: { to: string; label: string }; children: React.ReactNode }) {
    return (
        <section className="container-x py-10 sm:py-14">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 className="section-title">{title}</h2>
                    {text && <p className="mt-1 text-slate-500">{text}</p>}
                </div>
                {link && <Link to={link.to} className="flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline">{link.label} <ArrowRight className="h-4 w-4" /></Link>}
            </div>
            {children}
        </section>
    );
}

export default function Home() {
    const [latest, setLatest] = useState<Property[] | null>(null);
    const { rows } = useMarket();
    const cities = useCities();
    const settings = useSettings();
    const [recentIds] = useLocalList<string>(RECENT_KEY);
    const recent = usePropertiesByIds(recentIds.slice(0, 4));

    useEffect(() => {
        supabase.from('properties').select(CARD_SELECT).eq('status', 'approved')
            .order('is_featured', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(8)
            .then(({ data }) => setLatest((data ?? []) as Property[]));
    }, []);

    const cityCounts = countBy(rows, r => r.city);
    const topCities = [...cities].sort((a, b) => (cityCounts[b] ?? 0) - (cityCounts[a] ?? 0) || a.localeCompare(b)).slice(0, 8);

    return (
        <>
            <SEO
                title="Home"
                description="Zameengar is Pakistan's trusted real estate marketplace to buy, rent, and sell properties. Discover houses, apartments, and commercial spaces."
                url="https://zameengar.com/"
            />

            <section className="relative bg-brand-950 px-4 py-16 text-center sm:py-24">
                <img alt="" fetchPriority="high" decoding="async" sizes="100vw"
                    src={`${HERO}&w=1200`}
                    srcSet={[480, 800, 1200, 1920].map(w => `${HERO}&w=${w} ${w}w`).join(', ')}
                    className="absolute inset-0 h-full w-full object-cover opacity-35" />
                <div className="absolute inset-0 bg-gradient-to-b from-brand-950/70 via-brand-950/30 to-brand-950/80" />
                <div className="relative">
                    <h1 className="mx-auto max-w-3xl animate-fade-up text-3xl font-extrabold leading-tight text-white sm:text-5xl">
                        {settings.hero_title || <>Search properties for sale and rent in <span className="text-brand-400">Pakistan</span></>}
                    </h1>
                    <p className="mx-auto mt-3 mb-8 max-w-xl text-brand-100/80">
                        {settings.hero_subtitle || 'Houses, plots, apartments and commercial spaces, listed by owners, dealers and agencies.'}
                    </p>
                    <SearchPanel />
                </div>
            </section>

            <Section title="Browse Properties" text="Jump straight to what you are looking for.">
                <BrowseProperties rows={rows} />
            </Section>

            <Section title="Latest Listings" text="Featured and freshly approved properties." link={{ to: '/properties', label: 'View all' }}>
                {latest?.length === 0 ? (
                    <EmptyState title="No listings yet" text="Be the first to post a property."
                        action={<Link to="/dashboard/add-property" className="btn-primary">Post Property</Link>} />
                ) : (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        {latest ? latest.map(p => <PropertyCard key={p.id} property={p} />) : <CardSkeletons count={4} />}
                    </div>
                )}
            </Section>


            <Section title="Explore More" text="Tools that help you decide with confidence.">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    {TOOLS.map(({ to, icon: Icon, title, text }) => (
                        <Link key={to} to={to} className="card group p-5 transition hover:-translate-y-1 hover:border-brand-300 hover:shadow-lift">
                            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-700 group-hover:text-white"><Icon className="h-5 w-5" /></span>
                            <h3 className="mt-3 font-extrabold">{title}</h3>
                            <p className="mt-1 text-sm text-slate-500">{text}</p>
                        </Link>
                    ))}
                </div>
            </Section>

            {topCities.length > 0 && (
                <Section title="Popular Cities" link={{ to: '/area-guides', label: 'All area guides' }}>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                        {topCities.map(city => (
                            <Link key={city} to={`/properties?city=${encodeURIComponent(city)}`}
                                className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 to-brand-950 p-5 text-white transition hover:-translate-y-1 hover:shadow-lift">
                                <MapPinned className="absolute -right-4 -top-4 h-24 w-24 text-white/10 transition group-hover:scale-110" />
                                <div className="text-lg font-extrabold">{city}</div>
                                <div className="mt-6 text-sm text-brand-200">{cityCounts[city] ?? 0} {cityCounts[city] === 1 ? 'property' : 'properties'}</div>
                            </Link>
                        ))}
                    </div>
                </Section>
            )}

            {recent.items.length > 0 && (
                <Section title="Recently Viewed" text="Pick up where you left off.">
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        {recent.items.map(p => <PropertyCard key={p.id} property={p} />)}
                    </div>
                </Section>
            )}

            <Section title="Why Zameengar">
                <div className="grid gap-5 md:grid-cols-3">
                    {[
                        { icon: ShieldCheck, title: 'Reviewed listings', text: 'Every ad is checked by our team before it goes live.' },
                        { icon: Wallet, title: 'Free to list', text: 'Post your property with photos at no cost.' },
                        { icon: Headset, title: 'Direct contact', text: 'Call, WhatsApp or message the advertiser yourself.' },
                    ].map(({ icon: Icon, title, text }) => (
                        <div key={title} className="card p-6">
                            <Icon className="h-8 w-8 text-brand-600" />
                            <h3 className="mt-3 text-lg font-extrabold">{title}</h3>
                            <p className="mt-1 text-sm text-slate-500">{text}</p>
                        </div>
                    ))}
                </div>
            </Section>

            <section className="container-x pb-16">
                <div className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-gradient-to-r from-brand-800 to-brand-950 px-6 py-10 text-center md:flex-row md:px-12 md:text-left">
                    <div>
                        <h2 className="text-2xl font-extrabold text-white sm:text-3xl">Want to sell or rent out your property?</h2>
                        <p className="mt-2 text-brand-200">Reach buyers and tenants across Pakistan.</p>
                    </div>
                    <Link to="/dashboard/add-property" className="btn-accent !px-7 !py-3.5">Post Your Property For Free</Link>
                </div>
            </section>
        </>
    );
}
