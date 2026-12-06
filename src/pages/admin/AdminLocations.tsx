import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Download, Upload } from 'lucide-react';
import { EmptyState, PageHeader, Spinner, StatusBadge } from '../../components/ui/bits';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { useCities } from '../../lib/hooks';
import { downloadCSV, parseCSV, toCSV } from '../../lib/features';

interface Location { id: string; city: string; area: string | null; is_active: boolean }

const PAGE = 50;
const clean = (s: string) => s.replace(/[,()"\\%*]/g, ' ').trim();

export default function AdminLocations() {
    const { toast, confirm } = useUI();
    const cities = useCities();
    const [filterCity, setFilterCity] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(0);
    const [rows, setRows] = useState<Location[] | null>(null);
    const [total, setTotal] = useState(0);
    const [city, setCity] = useState('');
    const [areas, setAreas] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        let query = supabase.from('locations').select('id, city, area, is_active', { count: 'exact' });
        if (filterCity) query = query.eq('city', filterCity);
        const term = clean(search);
        if (term) query = query.or(`city.ilike.%${term}%,area.ilike.%${term}%`);
        const { data, error, count } = await query.order('city').order('area', { nullsFirst: true }).range(page * PAGE, page * PAGE + PAGE - 1);
        if (error) toast(error.message, 'error');
        setRows((data ?? []) as Location[]);
        setTotal(count ?? 0);
    }, [filterCity, search, page, toast]);

    useEffect(() => { load(); }, [load]);

    /** Adds the city (if new) and any localities, skipping ones that already exist. */
    const addMany = async (items: { city: string; area: string }[]) => {
        const wanted = new Map<string, { city: string; area: string | null }>();
        for (const item of items) {
            const c = item.city.trim(), a = item.area.trim();
            if (!c) continue;
            wanted.set(`${c.toLowerCase()}|`, { city: c, area: null });
            if (a) wanted.set(`${c.toLowerCase()}|${a.toLowerCase()}`, { city: c, area: a });
        }
        let added = 0;
        for (const row of wanted.values()) {
            const { error } = await supabase.from('locations').insert({ ...row, is_active: true });
            if (!error) added++;
            else if (error.code !== '23505') throw error;
        }
        // Without the unique index a repeated city could slip in; the list stays de-duplicated for visitors
        return added;
    };

    const run = async (items: { city: string; area: string }[]) => {
        setBusy(true);
        try {
            const added = await addMany(items);
            toast(added ? `Added ${added} location${added === 1 ? '' : 's'}.` : 'Nothing new to add.', added ? 'success' : 'info');
            setAreas('');
            load();
        } catch (e) {
            toast((e as Error).message, 'error');
        }
        setBusy(false);
    };

    const add = (e: React.FormEvent) => {
        e.preventDefault();
        const list = areas.split('\n').map(a => a.trim()).filter(Boolean);
        run(list.length ? list.map(area => ({ city, area })) : [{ city, area: '' }]);
    };

    const importCSV = async (file?: File) => {
        if (!file) return;
        const items = parseCSV(await file.text()).map(r => ({ city: r.city ?? '', area: r.area ?? '' })).filter(r => r.city);
        if (!items.length) return toast('The file needs a "city" column, and optionally "area".', 'error');
        run(items.slice(0, 2000));
    };

    const exportCSV = async () => {
        const all: Location[] = [];
        for (let from = 0; ; from += 1000) {
            const { data } = await supabase.from('locations').select('id, city, area, is_active').order('city').order('id').range(from, from + 999);
            all.push(...((data ?? []) as Location[]));
            if ((data?.length ?? 0) < 1000) break;
        }
        downloadCSV('locations.csv', toCSV(all as unknown as Record<string, unknown>[], ['city', 'area', 'is_active']));
    };

    const change = async (promise: PromiseLike<{ error: { message: string } | null }>) => {
        const { error } = await promise;
        if (error) return toast(error.message, 'error');
        load();
    };

    const remove = async (l: Location) => {
        const name = l.area ? `${l.area}, ${l.city}` : l.city;
        if (!(await confirm({ title: 'Delete location?', message: l.area ? name : `${name} will no longer be offered as a city. Existing listings keep it.`, danger: true, confirmLabel: 'Delete' }))) return;
        change(supabase.from('locations').delete().eq('id', l.id));
    };

    return (
        <>
            <PageHeader title="Cities & localities" text={`${total} entries`} action={
                <div className="flex gap-2">
                    <button onClick={exportCSV} className="btn-outline"><Download className="h-4 w-4" /> Export CSV</button>
                    <label className="btn-outline cursor-pointer" title="Columns: city, area">
                        <Upload className="h-4 w-4" /> Import CSV
                        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={e => { importCSV(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                </div>
            } />

            <form onSubmit={add} className="card mb-5 grid gap-3 p-4 md:grid-cols-[1fr_1.5fr_auto] md:items-end">
                <label className="block"><span className="label">City</span>
                    <input className="input" required list="admin-cities" value={city} onChange={e => setCity(e.target.value)} placeholder="Existing or new city" />
                    <datalist id="admin-cities">{cities.map(c => <option key={c} value={c} />)}</datalist>
                </label>
                <label className="block"><span className="label">Localities (one per line, optional)</span>
                    <textarea className="input" rows={2} value={areas} onChange={e => setAreas(e.target.value)} />
                </label>
                <button type="submit" className="btn-primary" disabled={busy}><Plus className="h-4 w-4" /> {busy ? 'Adding…' : 'Add'}</button>
            </form>

            <div className="mb-3 flex flex-wrap gap-2">
                <select className="input !w-auto" aria-label="Filter by city" value={filterCity} onChange={e => { setFilterCity(e.target.value); setPage(0); }}>
                    <option value="">All cities</option>
                    {cities.map(c => <option key={c}>{c}</option>)}
                </select>
                <input className="input !w-64" placeholder="Search locations" aria-label="Search locations" value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} />
            </div>

            {!rows ? <Spinner /> : !rows.length ? <EmptyState title="No locations found" /> : (
                <div className="card divide-y divide-slate-100">
                    {rows.map(l => (
                        <div key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                            <span className="min-w-0 flex-1 truncate">
                                {l.area ? <><b className="text-ink">{l.area}</b> <span className="text-sm text-slate-500">{l.city}</span></> : <b className="text-ink">{l.city} <span className="badge bg-brand-50 text-brand-700">City</span></b>}
                            </span>
                            <StatusBadge status={l.is_active ? 'active' : 'suspended'} />
                            <button onClick={() => change(supabase.from('locations').update({ is_active: !l.is_active }).eq('id', l.id))} className="btn-outline btn-sm w-20">{l.is_active ? 'Disable' : 'Enable'}</button>
                            <button onClick={() => remove(l)} aria-label={`Delete ${l.area ?? l.city}`} className="btn-outline btn-sm !text-red-600"><Trash2 className="h-4 w-4" /></button>
                        </div>
                    ))}
                </div>
            )}
            {total > PAGE && (
                <div className="mt-4 flex items-center justify-center gap-3 text-sm">
                    <button className="btn-outline btn-sm" disabled={!page} onClick={() => setPage(p => p - 1)}>Previous</button>
                    <span>Page {page + 1} of {Math.ceil(total / PAGE)}</span>
                    <button className="btn-outline btn-sm" disabled={(page + 1) * PAGE >= total} onClick={() => setPage(p => p + 1)}>Next</button>
                </div>
            )}
        </>
    );
}
