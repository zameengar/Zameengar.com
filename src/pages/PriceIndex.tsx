import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp } from 'lucide-react';
import SEO from '../components/SEO';
import { EmptyState, Spinner } from '../components/ui/bits';
import { averagePerMarla, countBy, useMarket } from '../lib/hooks';
import { formatPrice } from '../lib/format';
import { PROPERTY_TYPES } from '../lib/constants';

export default function PriceIndex() {
    const { rows, loading } = useMarket();
    const [purpose, setPurpose] = useState('Sale');
    const [type, setType] = useState('House');

    const matching = rows.filter(r => r.purpose === purpose && r.property_type === type);
    const table = Object.keys(countBy(matching, r => r.city))
        .map(city => {
            const mine = matching.filter(r => r.city === city);
            return { city, count: mine.length, average: averagePerMarla(mine) ?? 0 };
        })
        .sort((a, b) => b.average - a.average);
    const max = Math.max(1, ...table.map(r => r.average));

    return (
        <div className="container-x py-8">
            <SEO title="Property Price Index" description="Average property asking prices per Marla by city." url="https://zameengar.com/price-index" />
            <h1 className="section-title">Property Price Index</h1>
            <p className="mt-1 max-w-2xl text-slate-500">Average asking price per Marla, calculated from the listings that are live on Zameengar today.</p>

            <div className="mt-6 flex flex-wrap items-center gap-2">
                {['Sale', 'Rent'].map(p => <button key={p} onClick={() => setPurpose(p)} className={purpose === p ? 'chip-on' : 'chip-off'}>For {p}</button>)}
                <select aria-label="Property type" className="input !w-auto" value={type} onChange={e => setType(e.target.value)}>
                    {PROPERTY_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
            </div>

            <div className="mt-6">
                {loading ? <Spinner /> : table.length === 0 ? (
                    <EmptyState icon={TrendingUp} title="No data for this selection" text="Averages appear once there are live listings of this kind." />
                ) : (
                    <div className="card divide-y divide-slate-100">
                        {table.map(r => (
                            <Link key={r.city} to={`/properties?city=${encodeURIComponent(r.city)}&type=${type}&purpose=${purpose}`}
                                className="grid items-center gap-2 p-4 hover:bg-slate-50 sm:grid-cols-[160px_1fr_200px]">
                                <div>
                                    <div className="font-extrabold text-ink">{r.city}</div>
                                    <div className="text-xs text-slate-400">{r.count} {r.count === 1 ? 'listing' : 'listings'}{r.count < 5 && ' · small sample'}</div>
                                </div>
                                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                                    <div className="h-full rounded-full bg-brand-600" style={{ width: `${(r.average / max) * 100}%` }} />
                                </div>
                                <div className="font-bold text-brand-800 sm:text-right">{formatPrice(Math.round(r.average))} <span className="text-xs text-slate-400">/ Marla</span></div>
                            </Link>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
