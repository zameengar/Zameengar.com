import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Home, Map as PlotIcon, Store } from 'lucide-react';
import { countBy, type MarketRow } from '../lib/hooks';
import { toSearchString, type Filters } from '../lib/search';

interface Chip { label: string; filters: Filters }

const size = (value: number, unit: string, type?: string): Chip => ({
    label: `${value} ${unit}`,
    filters: { type, minArea: String(value), maxArea: String(value), unit },
});

const GROUPS = [
    { title: 'Homes', icon: Home, types: ['House', 'Apartment', 'Farmhouse'], main: 'House', sizes: [3, 5, 7, 10] },
    { title: 'Plots', icon: PlotIcon, types: ['Plot'], main: 'Plot', sizes: [3, 5, 8, 10] },
    { title: 'Commercial', icon: Store, types: ['Commercial'], main: 'Commercial', sizes: [2, 4, 5, 8] },
];
const TABS = ['Area size', 'By type', 'By city'] as const;

function BrowseCard({ group, rows }: { group: (typeof GROUPS)[number]; rows: MarketRow[] }) {
    const [tab, setTab] = useState<(typeof TABS)[number]>('Area size');
    const mine = rows.filter(r => group.types.includes(r.property_type));
    const byCity = Object.entries(countBy(mine, r => r.city)).sort((a, b) => b[1] - a[1]).slice(0, 6);

    const chips: Chip[] =
        tab === 'Area size' ? [...group.sizes.map(v => size(v, 'Marla', group.main)), size(1, 'Kanal', group.main), size(2, 'Kanal', group.main)]
            : tab === 'By type' ? group.types.flatMap(type => [
                { label: `${type} for sale`, filters: { type, purpose: 'Sale' } },
                { label: `${type} for rent`, filters: { type, purpose: 'Rent' } },
            ])
                : byCity.map(([city, count]) => ({ label: `${city} (${count})`, filters: { city, type: group.main } }));

    const Icon = group.icon;
    return (
        <div className="card p-5">
            <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Icon className="h-6 w-6" /></span>
                <div>
                    <h3 className="text-lg font-extrabold">{group.title}</h3>
                    <p className="text-xs text-slate-500">{mine.length} active {mine.length === 1 ? 'listing' : 'listings'}</p>
                </div>
            </div>
            <div className="mt-4 flex gap-4 border-b border-slate-100" role="tablist">
                {TABS.map(t => (
                    <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                        className={`-mb-px border-b-2 pb-2 text-sm font-bold ${tab === t ? 'border-brand-700 text-brand-800' : 'border-transparent text-slate-400 hover:text-slate-600'}`}>
                        {t}
                    </button>
                ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
                {chips.map(c => (
                    <Link key={c.label} to={`/properties?${toSearchString(c.filters)}`}
                        className="truncate rounded-xl border border-slate-200 px-3 py-2.5 text-center text-sm font-semibold text-slate-600 transition hover:border-brand-500 hover:bg-brand-50 hover:text-brand-800">
                        {c.label}
                    </Link>
                ))}
                {!chips.length && <p className="col-span-2 py-4 text-center text-sm text-slate-400">No listings yet</p>}
            </div>
        </div>
    );
}

export const BrowseProperties = ({ rows }: { rows: MarketRow[] }) => (
    <div className="grid gap-5 lg:grid-cols-3">
        {GROUPS.map(g => <BrowseCard key={g.title} group={g} rows={rows} />)}
    </div>
);
