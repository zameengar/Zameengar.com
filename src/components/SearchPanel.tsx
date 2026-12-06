import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ChevronDown } from 'lucide-react';
import { AREA_UNITS, PROPERTY_TYPES } from '../lib/constants';
import { useCities, useLocalities } from '../lib/hooks';
import { toSearchString, type Filters } from '../lib/search';
import { formatPrice } from '../lib/format';

/** Home page search box with Buy / Rent tabs and expandable options. */
export function SearchPanel() {
    const navigate = useNavigate();
    const cities = useCities();
    const [filters, setFilters] = useState<Filters>({ purpose: 'Sale', unit: 'Marla' });
    const [more, setMore] = useState(false);
    const localities = useLocalities(filters.city);

    const set = (key: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setFilters(f => ({ ...f, [key]: e.target.value }));

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const hasArea = filters.minArea || filters.maxArea;
        navigate(`/properties?${toSearchString({ ...filters, unit: hasArea ? filters.unit : undefined })}`);
    };

    return (
        <form onSubmit={submit} className="mx-auto w-full max-w-4xl text-left">
            <div className="flex justify-center gap-1">
                {[['Sale', 'Buy'], ['Rent', 'Rent']].map(([value, label]) => (
                    <button key={value} type="button" onClick={() => setFilters(f => ({ ...f, purpose: value }))}
                        aria-pressed={filters.purpose === value}
                        className={`rounded-t-xl px-8 py-2.5 text-sm font-extrabold uppercase tracking-wide transition ${filters.purpose === value ? 'bg-white text-brand-800' : 'bg-white/15 text-white hover:bg-white/25'}`}>
                        {label}
                    </button>
                ))}
            </div>
            <div className="rounded-2xl bg-white p-3 shadow-lift sm:p-4">
                <div className="grid gap-3 md:grid-cols-[1fr_1.6fr_auto]">
                    <label><span className="label">City</span>
                        <select className="input" value={filters.city ?? ''} onChange={e => setFilters(f => ({ ...f, city: e.target.value, location: undefined }))}>
                            <option value="">All cities</option>
                            {cities.map(c => <option key={c}>{c}</option>)}
                        </select>
                    </label>
                    {filters.city ? (
                        <label><span className="label">Location</span>
                            <input className="input" list="home-localities" placeholder="Locality or society" value={filters.location ?? ''} onChange={set('location')} />
                            <datalist id="home-localities">{localities.map(l => <option key={l} value={l} />)}</datalist>
                        </label>
                    ) : (
                        <label><span className="label">Location / keyword</span>
                            <input className="input" placeholder="Society, block, area or Ad ID" value={filters.q ?? ''} onChange={set('q')} />
                        </label>
                    )}
                    <button type="submit" className="btn-primary self-end px-8 !py-3"><Search className="h-4 w-4" /> Find</button>
                </div>

                {more && (
                    <div className="mt-3 grid animate-fade-up gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label><span className="label">Property type</span>
                            <select className="input" value={filters.type ?? ''} onChange={set('type')}>
                                <option value="">All types</option>
                                {PROPERTY_TYPES.map(t => <option key={t}>{t}</option>)}
                            </select>
                        </label>
                        <div>
                            <span className="label">Price (PKR) {filters.maxPrice && `· up to ${formatPrice(filters.maxPrice).slice(4)}`}</span>
                            <div className="flex gap-2">
                                <input className="input" type="number" min={0} placeholder="Min" aria-label="Minimum price" value={filters.minPrice ?? ''} onChange={set('minPrice')} />
                                <input className="input" type="number" min={0} placeholder="Max" aria-label="Maximum price" value={filters.maxPrice ?? ''} onChange={set('maxPrice')} />
                            </div>
                        </div>
                        <div>
                            <div className="flex justify-between">
                                <span className="label">Area</span>
                                <select aria-label="Area unit" className="mb-1.5 cursor-pointer bg-transparent text-xs font-bold text-brand-700 outline-none" value={filters.unit} onChange={set('unit')}>
                                    {AREA_UNITS.map(u => <option key={u}>{u}</option>)}
                                </select>
                            </div>
                            <div className="flex gap-2">
                                <input className="input" type="number" min={0} placeholder="Min" aria-label="Minimum area" value={filters.minArea ?? ''} onChange={set('minArea')} />
                                <input className="input" type="number" min={0} placeholder="Max" aria-label="Maximum area" value={filters.maxArea ?? ''} onChange={set('maxArea')} />
                            </div>
                        </div>
                        <label><span className="label">Bedrooms</span>
                            <select className="input" value={filters.beds ?? ''} onChange={set('beds')}>
                                <option value="">Any</option>
                                {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}+</option>)}
                            </select>
                        </label>
                    </div>
                )}

                <button type="button" onClick={() => setMore(!more)} aria-expanded={more}
                    className="mt-2 flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline">
                    {more ? 'Fewer options' : 'More options (type, price, area, beds)'}
                    <ChevronDown className={`h-4 w-4 transition ${more ? 'rotate-180' : ''}`} />
                </button>
            </div>
        </form>
    );
}
