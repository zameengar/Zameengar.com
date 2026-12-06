import { Link } from 'react-router-dom';
import { GitCompareArrows, X, Check } from 'lucide-react';
import SEO from '../components/SEO';
import { useCompare } from '../components/PropertyCard';
import { EmptyState, Spinner } from '../components/ui/bits';
import { usePropertiesByIds } from '../lib/hooks';
import { convertArea, formatPrice, locationLine, primaryImage, priceSuffix } from '../lib/format';
import type { Property } from '../lib/types';

const ROWS: [string, (p: Property) => React.ReactNode][] = [
    ['Price', p => <b className="text-brand-800">{formatPrice(p.price)}{priceSuffix(p)}</b>],
    ['Price per Marla', p => (p.area_value > 0 ? formatPrice(Math.round(p.price / convertArea(p.area_value, p.area_unit, 'Marla'))) : '—')],
    ['Purpose', p => `For ${p.purpose}`],
    ['Type', p => p.property_type],
    ['Location', p => locationLine(p)],
    ['Area', p => `${p.area_value} ${p.area_unit}`],
    ['Bedrooms', p => p.bedrooms || '—'],
    ['Bathrooms', p => p.bathrooms || '—'],
    ['Floors', p => p.floors ?? '—'],
    ['Parking', p => p.parking_spaces ?? '—'],
    ['Year built', p => p.year_built ?? '—'],
    ['Furnished', p => (p.furnished == null ? '—' : p.furnished ? 'Yes' : 'No')],
    ['Listed by', p => <span className="capitalize">{p.listed_by_type || 'owner'}</span>],
    ['Verified', p => (p.is_verified ? <Check className="h-5 w-5 text-brand-600" /> : '—')],
];

export default function Compare() {
    const { ids, remove, clear } = useCompare();
    const { items, loading } = usePropertiesByIds(ids);
    const features = [...new Set(items.flatMap(p => p.property_features?.map(f => f.feature_name) ?? []))];

    return (
        <div className="container-x py-8">
            <SEO title="Compare Properties" description="Compare properties side by side." url="https://zameengar.com/compare" />
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="section-title">Compare Properties</h1>
                    <p className="mt-1 text-slate-500">Up to 4 properties, side by side.</p>
                </div>
                {ids.length > 0 && <button onClick={clear} className="btn-outline">Clear all</button>}
            </div>

            {loading ? <Spinner /> : items.length === 0 ? (
                <EmptyState icon={GitCompareArrows} title="Nothing to compare yet" text="Use the compare button on any property to add it here."
                    action={<Link to="/properties" className="btn-primary">Browse properties</Link>} />
            ) : (
                <div className="card overflow-x-auto">
                    <table className="w-full min-w-[640px] table-fixed text-sm">
                        <thead>
                            <tr>
                                <th className="w-36 p-3" />
                                {items.map(p => (
                                    <th key={p.id} className="p-3 text-left align-top font-normal">
                                        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100">
                                            {primaryImage(p) && <img src={primaryImage(p)} alt="" className="h-full w-full object-cover" />}
                                            <button onClick={() => remove(p.id)} aria-label={`Remove ${p.title}`} className="absolute right-2 top-2 rounded-full bg-white p-1.5 shadow"><X className="h-4 w-4" /></button>
                                        </div>
                                        <Link to={`/properties/${p.id}`} className="mt-2 line-clamp-2 block font-bold text-ink hover:text-brand-700">{p.title}</Link>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {ROWS.map(([label, render]) => (
                                <tr key={label} className="border-t border-slate-100 even:bg-slate-50/60">
                                    <th className="td text-left text-xs font-bold uppercase text-slate-400">{label}</th>
                                    {items.map(p => <td key={p.id} className="td font-semibold">{render(p)}</td>)}
                                </tr>
                            ))}
                            {features.map(f => (
                                <tr key={f} className="border-t border-slate-100">
                                    <th className="td text-left text-xs font-semibold text-slate-400">{f}</th>
                                    {items.map(p => (
                                        <td key={p.id} className="td">
                                            {p.property_features?.some(x => x.feature_name === f) ? <Check className="h-5 w-5 text-brand-600" /> : <span className="text-slate-300">—</span>}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
