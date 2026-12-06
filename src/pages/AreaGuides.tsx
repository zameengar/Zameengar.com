import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, MapPinned } from 'lucide-react';
import SEO from '../components/SEO';
import { EmptyState, Spinner } from '../components/ui/bits';
import { averagePerMarla, countBy, useCities, useMarket, type MarketRow, useLocalities } from '../lib/hooks';
import { formatPrice } from '../lib/format';
import { PROPERTY_TYPES } from '../lib/constants';

function CityGuide({ city, rows }: { city: string; rows: MarketRow[] }) {
    const localities = useLocalities(city);
    const mine = rows.filter(r => r.city === city);
    const societies = Object.entries(countBy(mine, r => r.society || r.area)).sort((a, b) => b[1] - a[1]);
    const q = encodeURIComponent(city);

    return (
        <>
            <Link to="/area-guides" className="mb-4 inline-flex items-center gap-1 text-sm font-bold text-brand-700"><ArrowLeft className="h-4 w-4" /> All cities</Link>
            <h1 className="section-title">{city} Area Guide</h1>
            <p className="mt-1 text-slate-500">{mine.length} active listings in {city} right now.</p>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {['Sale', 'Rent'].map(purpose => (
                    <Link key={purpose} to={`/properties?city=${q}&purpose=${purpose}`} className="card flex items-center justify-between p-5 hover:border-brand-300">
                        <div>
                            <div className="text-lg font-extrabold text-ink">Properties for {purpose.toLowerCase()}</div>
                            <div className="text-sm text-slate-500">{mine.filter(r => r.purpose === purpose).length} listings</div>
                        </div>
                        <ArrowRight className="h-5 w-5 text-brand-600" />
                    </Link>
                ))}
            </div>

            <div className="card mt-6 overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50"><tr><th className="th">Property type</th><th className="th">Listings</th><th className="th">Avg. sale price / Marla</th></tr></thead>
                    <tbody>
                        {PROPERTY_TYPES.map(type => {
                            const ofType = mine.filter(r => r.property_type === type);
                            const avg = averagePerMarla(ofType.filter(r => r.purpose === 'Sale'));
                            return (
                                <tr key={type} className="border-t border-slate-100">
                                    <td className="td"><Link to={`/properties?city=${q}&type=${type}`} className="font-bold text-brand-700 hover:underline">{type}</Link></td>
                                    <td className="td">{ofType.length}</td>
                                    <td className="td font-semibold">{avg ? formatPrice(Math.round(avg)) : '—'}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <h2 className="mb-3 mt-8 text-xl font-extrabold">Societies & localities</h2>
            {societies.length ? (
                <div className="flex flex-wrap gap-2">
                    {societies.map(([name, count]) => (
                        <Link key={name} to={`/properties?city=${q}&q=${encodeURIComponent(name)}`} className="chip-off">{name} ({count})</Link>
                    ))}
                </div>
            ) : <p className="text-sm text-slate-500">No society information in current listings.</p>}
            {localities.length > 0 && (
                <div className="mt-8">
                    <h2 className="mb-3 text-lg font-extrabold">Localities in {city}</h2>
                    <div className="flex flex-wrap gap-2">
                        {localities.map(l => <Link key={l} to={`/properties?city=${q}&location=${encodeURIComponent(l)}`} className="chip-off">{l}</Link>)}
                    </div>
                </div>
            )}
        </>
    );
}

export default function AreaGuides() {
    const [params] = useSearchParams();
    const city = params.get('city');
    const cities = useCities();
    const { rows, loading } = useMarket();
    const counts = countBy(rows, r => r.city);

    return (
        <div className="container-x py-8">
            <SEO title={city ? `${city} Area Guide` : 'Area Guides'} description="City-by-city property guides for Pakistan." url="https://zameengar.com/area-guides" />
            {loading ? <Spinner /> : city ? <CityGuide city={city} rows={rows} /> : (
                <>
                    <h1 className="section-title">Area Guides</h1>
                    <p className="mt-1 text-slate-500">Pick a city to see what is on the market and what it costs.</p>
                    {cities.length === 0 ? <div className="mt-6"><EmptyState icon={MapPinned} title="No cities yet" /></div> : (
                        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
                            {cities.map(c => (
                                <Link key={c} to={`/area-guides?city=${encodeURIComponent(c)}`} className="card group p-5 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift">
                                    <MapPinned className="h-7 w-7 text-brand-600" />
                                    <h2 className="mt-3 text-lg font-extrabold">{c}</h2>
                                    <p className="text-sm text-slate-500">{counts[c] ?? 0} listings</p>
                                </Link>
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
