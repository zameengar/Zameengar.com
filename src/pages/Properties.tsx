import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, ChevronLeft, ChevronRight, BookmarkPlus, List, LayoutGrid, Search } from 'lucide-react';
import SEO from '../components/SEO';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyRow } from '../components/PropertyRow';
import { CardSkeletons, EmptyState } from '../components/ui/bits';
import { PAGE_SIZE, readFilters, searchProperties, toSearchString, type FilterKey, type Filters } from '../lib/search';
import { AREA_UNITS, PROPERTY_TYPES, SORT_OPTIONS } from '../lib/constants';
import { formatPrice } from '../lib/format';
import { useCities, useLocalities } from '../lib/hooks';
import { SEARCHES_KEY, useLocalList, type SavedSearch } from '../lib/localStore';
import { useUI } from '../contexts/UIContext';
import type { Property } from '../lib/types';

export function describeSearch(f: Filters) {
    const parts = [
        f.type ? `${f.type}s` : 'Properties',
        f.purpose ? `for ${f.purpose}` : '',
        f.city || f.location ? 'in ' + [f.location, f.city].filter(Boolean).join(', ') : '',
    ];
    return parts.filter(Boolean).join(' ');
}

const CHIP_LABELS: Record<FilterKey, (v: string, f: Filters) => string> = {
    q: v => `“${v}”`,
    city: v => v,
    location: v => v,
    purpose: v => `For ${v}`,
    type: v => v,
    listedBy: v => `By ${v}`,
    minPrice: v => `From ${formatPrice(v)}`,
    maxPrice: v => `Up to ${formatPrice(v)}`,
    beds: v => `${v}+ beds`,
    baths: v => `${v}+ baths`,
    minArea: (v, f) => `Min ${v} ${f.unit ?? 'Marla'}`,
    maxArea: (v, f) => `Max ${v} ${f.unit ?? 'Marla'}`,
    unit: () => '',
    verified: () => 'Verified only',
    furnished: () => 'Furnished',
};

function FilterForm({ applied, onApply, onReset }: { applied: Filters; onApply: (f: Filters) => void; onReset: () => void }) {
    const cities = useCities();
    const [draft, setDraft] = useState<Filters>(applied);
    const key = toSearchString(applied);
    // Keep the form in step with the URL (header links, back button, removed chips)
    useEffect(() => setDraft(applied), [key]); // eslint-disable-line react-hooks/exhaustive-deps

    const set = (k: FilterKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const el = e.target;
        const value = el instanceof HTMLInputElement && el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value;
        setDraft(d => ({ ...d, [k]: value }));
    };

    const localities = useLocalities(draft.city);
    const range = (label: string, min: FilterKey, max: FilterKey) => (
        <div>
            <span className="label">{label}</span>
            <div className="flex gap-2">
                <input className="input" type="number" min={0} placeholder="Min" aria-label={`Minimum ${label}`} value={draft[min] ?? ''} onChange={set(min)} />
                <input className="input" type="number" min={0} placeholder="Max" aria-label={`Maximum ${label}`} value={draft[max] ?? ''} onChange={set(max)} />
            </div>
        </div>
    );

    return (
        <form onSubmit={e => { e.preventDefault(); onApply(draft); }} className="space-y-4">
            <label className="block"><span className="label">Keyword / Ad ID</span>
                <input className="input" placeholder="Society, block, #12…" value={draft.q ?? ''} onChange={set('q')} />
            </label>
            <label className="block"><span className="label">Purpose</span>
                <select className="input" value={draft.purpose ?? ''} onChange={set('purpose')}>
                    <option value="">Buy or rent</option>
                    <option value="Sale">Buy</option>
                    <option value="Rent">Rent</option>
                </select>
            </label>
            <label className="block"><span className="label">City</span>
                <input className="input" list="city-options" placeholder="Any city" value={draft.city ?? ''} onChange={set('city')} />
                <datalist id="city-options">{cities.map(c => <option key={c} value={c} />)}</datalist>
            </label>
            <label className="block"><span className="label">Location</span>
                <input className="input" list="locality-filter" placeholder={draft.city ? 'Locality or society' : 'Choose a city for suggestions'} value={draft.location ?? ''} onChange={set('location')} />
                <datalist id="locality-filter">{localities.map(l => <option key={l} value={l} />)}</datalist>
            </label>
            <label className="block"><span className="label">Property type</span>
                <select className="input" value={draft.type ?? ''} onChange={set('type')}>
                    <option value="">All types</option>
                    {PROPERTY_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
            </label>
            {range('Price (PKR)', 'minPrice', 'maxPrice')}
            <label className="block"><span className="label">Area unit</span>
                <select className="input" value={draft.unit ?? 'Marla'} onChange={set('unit')}>
                    {AREA_UNITS.map(u => <option key={u}>{u}</option>)}
                </select>
            </label>
            {range('Area', 'minArea', 'maxArea')}
            <div className="grid grid-cols-2 gap-2">
                {(['beds', 'baths'] as const).map(k => (
                    <label key={k}><span className="label">{k === 'beds' ? 'Beds' : 'Baths'}</span>
                        <select className="input" value={draft[k] ?? ''} onChange={set(k)}>
                            <option value="">Any</option>
                            {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}+</option>)}
                        </select>
                    </label>
                ))}
            </div>
            <label className="block"><span className="label">Listed by</span>
                <select className="input" value={draft.listedBy ?? ''} onChange={set('listedBy')}>
                    <option value="">Anyone</option>
                    <option value="owner">Owner</option>
                    <option value="dealer">Dealer</option>
                    <option value="agency">Agency</option>
                </select>
            </label>
            <div className="space-y-2 text-sm font-semibold text-slate-600">
                {([['verified', 'Verified listings only'], ['furnished', 'Furnished only']] as const).map(([k, label]) => (
                    <label key={k} className="flex cursor-pointer items-center gap-2">
                        <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={!!draft[k]} onChange={set(k)} /> {label}
                    </label>
                ))}
            </div>
            <div className="flex gap-2 pt-1">
                <button type="submit" className="btn-primary flex-1"><Search className="h-4 w-4" /> Search</button>
                <button type="button" onClick={onReset} className="btn-outline">Reset</button>
            </div>
        </form>
    );
}

export default function Properties() {
    const [params, setParams] = useSearchParams();
    const filters = readFilters(params);
    const sort = params.get('sort') || 'newest';
    const page = Math.max(1, Number(params.get('page')) || 1);
    const view = params.get('view') === 'grid' ? 'grid' : 'list';

    const [result, setResult] = useState<{ items: Property[]; total: number }>({ items: [], total: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [drawer, setDrawer] = useState(false);
    const [saved, updateSaved] = useLocalList<SavedSearch>(SEARCHES_KEY);
    const { toast, prompt } = useUI();

    const filterString = toSearchString(filters);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        searchProperties(readFilters(new URLSearchParams(filterString)), sort, page)
            .then(r => { if (!cancelled) setResult(r); })
            .catch(e => {
                if (cancelled) return;
                console.error(e);
                setResult({ items: [], total: 0 });
                setError('Could not load properties. Check your connection and try again.');
            })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [filterString, sort, page]);

    const navigateTo = (next: Filters, extra: { sort?: string; page?: number; view?: string } = {}) => {
        const hasArea = next.minArea || next.maxArea;
        setParams(toSearchString({ ...next, unit: hasArea ? next.unit || 'Marla' : undefined }, {
            sort: (extra.sort ?? sort) === 'newest' ? '' : extra.sort ?? sort,
            view: (extra.view ?? view) === 'grid' ? 'grid' : '',
            page: extra.page && extra.page > 1 ? String(extra.page) : '',
        }));
    };

    const saveSearch = async () => {
        const name = await prompt({
            title: 'Save this search',
            input: { label: 'Name', defaultValue: describeSearch(filters) },
            confirmLabel: 'Save',
        });
        if (!name?.trim()) return;
        updateSaved(() => [{ name: name.trim(), query: filterString, createdAt: new Date().toISOString() }, ...saved.filter(s => s.query !== filterString)].slice(0, 20));
        toast('Search saved. Find it in your dashboard under Saved Searches.');
    };

    const pages = Math.ceil(result.total / PAGE_SIZE);
    const chips = (Object.entries(filters) as [FilterKey, string][]).filter(([k, v]) => v && k !== 'unit');
    const title = describeSearch(filters);

    return (
        <div className="container-x py-6">
            <SEO title={title} description="Browse properties for sale and rent across Pakistan on Zameengar." url="https://zameengar.com/properties" />
            <nav className="mb-3 text-xs font-semibold text-slate-400" aria-label="Breadcrumb">
                <Link to="/" className="hover:text-brand-700">Home</Link> / <Link to="/properties" className="hover:text-brand-700">Properties</Link>
                {filters.city && <> / {filters.city}</>}
            </nav>

            <div className="flex gap-6">
                <aside className="hidden w-72 shrink-0 lg:block">
                    <div className="card p-5">
                        <h2 className="mb-4 text-lg font-extrabold">Filters</h2>
                        <FilterForm applied={filters} onApply={f => navigateTo(f)} onReset={() => setParams('')} />
                    </div>
                </aside>

                <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-extrabold">{title}</h1>
                    <p className="text-sm text-slate-500" aria-live="polite">
                        {loading ? 'Searching…' : `${result.total} ${result.total === 1 ? 'property' : 'properties'} found`}
                    </p>

                    <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                        {['', ...PROPERTY_TYPES].map(t => (
                            <button key={t} onClick={() => navigateTo({ ...filters, type: t })}
                                className={`shrink-0 ${(filters.type ?? '') === t ? 'chip-on' : 'chip-off'}`}>
                                {t || 'All types'}
                            </button>
                        ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button onClick={() => setDrawer(true)} className="btn-outline lg:hidden">
                            <SlidersHorizontal className="h-4 w-4" /> Filters{chips.length > 0 && ` (${chips.length})`}
                        </button>
                        <select aria-label="Sort by" className="input min-w-0 flex-1 sm:!w-auto sm:flex-none" value={sort} onChange={e => navigateTo(filters, { sort: e.target.value })}>
                            {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        <button onClick={saveSearch} className="btn-outline"><BookmarkPlus className="h-4 w-4" /> <span className="sr-only sm:not-sr-only">Save search</span></button>
                        <div className="ml-auto hidden rounded-xl border border-slate-200 bg-white p-1 sm:flex">
                            {([['list', List], ['grid', LayoutGrid]] as const).map(([v, Icon]) => (
                                <button key={v} onClick={() => navigateTo(filters, { view: v, page })} aria-label={`${v} view`} aria-pressed={view === v}
                                    className={`rounded-lg p-1.5 ${view === v ? 'bg-brand-700 text-white' : 'text-slate-400'}`}>
                                    <Icon className="h-4 w-4" />
                                </button>
                            ))}
                        </div>
                    </div>

                    {chips.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                            {chips.map(([k, v]) => (
                                <button key={k} onClick={() => navigateTo({ ...filters, [k]: undefined })}
                                    className="badge bg-brand-100 normal-case text-brand-800 hover:bg-brand-200">
                                    {CHIP_LABELS[k](v, filters)} <X className="h-3 w-3" />
                                </button>
                            ))}
                            <button onClick={() => setParams('')} className="text-xs font-bold text-slate-500 underline">Clear all</button>
                        </div>
                    )}


                    <div className="mt-5">
                        {loading ? (
                            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"><CardSkeletons /></div>
                        ) : error ? (
                            <EmptyState title="Something went wrong" text={error} />
                        ) : result.items.length === 0 ? (
                            <EmptyState title="No matching properties" text="Try a wider price or area range, or remove some filters."
                                action={<button onClick={() => setParams('')} className="btn-primary">Show all properties</button>} />
                        ) : view === 'grid' ? (
                            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                                {result.items.map(p => <PropertyCard key={p.id} property={p} />)}
                            </div>
                        ) : (
                            <div className="space-y-4">{result.items.map(p => <PropertyRow key={p.id} property={p} />)}</div>
                        )}
                    </div>

                    {pages > 1 && (
                        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
                            <button className="btn-outline" disabled={page <= 1} onClick={() => { navigateTo(filters, { page: page - 1 }); window.scrollTo(0, 0); }}>
                                <ChevronLeft className="h-4 w-4" /> Previous
                            </button>
                            <span className="text-sm font-semibold">Page {page} of {pages}</span>
                            <button className="btn-outline" disabled={page >= pages} onClick={() => { navigateTo(filters, { page: page + 1 }); window.scrollTo(0, 0); }}>
                                Next <ChevronRight className="h-4 w-4" />
                            </button>
                        </nav>
                    )}
                </div>
            </div>

            {drawer && (
                <div className="fixed inset-0 z-[120] bg-ink/60 lg:hidden" onClick={() => setDrawer(false)}>
                    <div className="absolute inset-y-0 right-0 w-full max-w-sm overflow-y-auto bg-white p-5" onClick={e => e.stopPropagation()}>
                        <div className="mb-4 flex items-center justify-between">
                            <h2 className="text-lg font-extrabold">Filters</h2>
                            <button onClick={() => setDrawer(false)} aria-label="Close filters"><X className="h-6 w-6" /></button>
                        </div>
                        <FilterForm applied={filters} onApply={f => { navigateTo(f); setDrawer(false); }} onReset={() => { setParams(''); setDrawer(false); }} />
                    </div>
                </div>
            )}
        </div>
    );
}
