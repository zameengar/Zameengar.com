import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Pencil, Trash2, Eye, Download, RotateCcw, PlusCircle } from 'lucide-react';
import { PageHeader, Spinner, StatusBadge, EmptyState } from '../../components/ui/bits';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { formatDate, formatPrice } from '../../lib/format';
import { deleteProperty, trashProperty } from '../../lib/properties';
import { downloadCSV, PROPERTY_CSV_COLUMNS, toCSV } from '../../lib/features';
import type { Property } from '../../lib/types';

type AdminRow = Property & { owner: { full_name: string | null; email: string | null } | null };

export default function AdminProperties({ initialFilter = 'all' }: { initialFilter?: string }) {
    const { toast, confirm, prompt } = useUI();
    const [filter, setFilter] = useState(initialFilter);
    const [input, setInput] = useState('');
    const [search, setSearch] = useState('');
    const [rows, setRows] = useState<AdminRow[] | null>(null);
    const [selected, setSelected] = useState<string[]>([]);

    const load = useCallback(async () => {
        let query = supabase.from('properties')
            .select('*, owner:profiles!properties_owner_id_fkey(full_name, email)')
            .order('created_at', { ascending: false });
        query = filter === 'all' ? query.neq('status', 'trashed') : query.eq('status', filter);
        const term = search.replace(/[,()"\\%*]/g, ' ').trim();
        const adId = term.match(/^#?(\d{1,9})$/)?.[1];
        if (adId) query = query.eq('ad_id', Number(adId));
        else if (term) query = query.or(`title.ilike.%${term}%,city.ilike.%${term}%`);
        const { data, error } = await query;
        if (error) toast(`Error fetching properties: ${error.message}`, 'error');
        setRows((data ?? []) as AdminRow[]);
        setSelected([]);
    }, [filter, search, toast]);

    useEffect(() => {
        setRows(null);
        load();
    }, [load]);

    const update = async (id: string, changes: Record<string, unknown>, message: string) => {
        const { error } = await supabase.from('properties').update(changes).eq('id', id);
        if (error) return toast(error.message, 'error');
        toast(message);
        load();
    };

    const bulk = async (changes: Record<string, unknown>, label: string) => {
        if (!(await confirm({ title: `${label} ${selected.length} listing(s)?`, confirmLabel: label }))) return;
        const { data, error } = await supabase.from('properties').update(changes).in('id', selected).select('id');
        if (error) return toast(error.message, 'error');
        toast(`${data?.length ?? 0} listing(s) updated.`);
        load();
    };

    const reject = async (row: AdminRow) => {
        const reason = await prompt({ title: row.status === 'approved' ? 'Take down listing' : 'Reject listing', input: { label: 'Reason shown to the owner' }, confirmLabel: 'Reject', danger: true });
        if (reason !== null) update(row.id, { status: 'rejected', rejection_reason: reason.trim() || 'Does not meet listing requirements' }, 'Listing rejected.');
    };

    const remove = async (row: AdminRow) => {
        const forever = row.status === 'trashed';
        if (!(await confirm({ title: forever ? 'Delete forever?' : 'Move to recycle bin?', message: forever ? `“${row.title}” will be permanently removed.` : row.title, confirmLabel: forever ? 'Delete forever' : 'Move to bin', danger: true }))) return;
        try {
            if (!forever && await trashProperty(row.id)) toast('Moved to recycle bin.');
            else {
                await deleteProperty(row.id);
                toast('Property deleted.');
            }
            load();
        } catch (e) {
            toast((e as Error).message, 'error');
        }
    };

    return (
        <>
            <PageHeader title="Properties" action={
                <div className="flex flex-wrap gap-2">
                <button disabled={!rows?.length} className="btn-outline" onClick={() => downloadCSV('properties.csv', toCSV(
                    rows!.map(r => ({ ...r, owner_name: r.owner?.full_name, owner_email: r.owner?.email })) as unknown as Record<string, unknown>[],
                    ['ad_id', ...PROPERTY_CSV_COLUMNS, 'status', 'owner_name', 'owner_email', 'created_at']))}>
                    <Download className="h-4 w-4" /> Export CSV
                </button>
                <Link to="/admin/add-property" className="btn-primary"><PlusCircle className="h-4 w-4" /> Add property</Link>
                </div>
            } />
            <div className="mb-5 flex flex-col justify-between gap-3 lg:flex-row">
                <div className="flex flex-wrap gap-2">
                    {['all', 'pending', 'approved', 'rejected', 'sold', 'trashed'].map(f => (
                        <button key={f} onClick={() => setFilter(f)} className={`capitalize ${filter === f ? 'chip-on' : 'chip-off'}`}>{f === 'trashed' ? 'Recycle bin' : f}</button>
                    ))}
                </div>
                <form onSubmit={e => { e.preventDefault(); setSearch(input); }} className="flex gap-2">
                    <input className="input" placeholder="Title, city or Ad ID" aria-label="Search properties" value={input} onChange={e => { setInput(e.target.value); if (!e.target.value) setSearch(''); }} />
                    <button className="btn-dark" aria-label="Search"><Search className="h-4 w-4" /></button>
                </form>
            </div>

            {selected.length > 0 && (
                <div className="card mb-3 flex flex-wrap items-center gap-2 p-3 text-sm">
                    <b className="mr-2">{selected.length} selected</b>
                    <button className="btn-primary btn-sm" onClick={() => bulk({ status: 'approved', rejection_reason: null, published_at: new Date().toISOString() }, 'Approve')}>Approve</button>
                    <button className="btn-outline btn-sm" onClick={() => bulk({ status: 'rejected', rejection_reason: 'Does not meet listing requirements' }, 'Reject')}>Reject</button>
                    <button className="btn-outline btn-sm" onClick={() => bulk({ is_featured: true }, 'Feature')}>Feature</button>
                    <button className="btn-outline btn-sm" onClick={() => bulk({ is_featured: false }, 'Unfeature')}>Unfeature</button>
                    <button className="btn-outline btn-sm" onClick={() => bulk({ is_verified: true }, 'Verify')}>Verify</button>
                    <button className="btn-outline btn-sm !text-red-600" onClick={() => bulk({ status: 'trashed' }, 'Move to bin')}>Move to bin</button>
                </div>
            )}

            {!rows ? <Spinner /> : !rows.length ? <EmptyState title="No properties found" /> : (
                <div className="card overflow-x-auto">
                    <table className="w-full min-w-[820px] text-sm">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="th w-10"><input type="checkbox" aria-label="Select all" className="h-4 w-4 accent-brand-700" checked={selected.length === rows.length} onChange={e => setSelected(e.target.checked ? rows.map(r => r.id) : [])} /></th>
                                {['Property', 'Owner', 'Price', 'Status', 'Actions'].map(h => <th key={h} className="th">{h}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(p => (
                                <tr key={p.id} className="border-t border-slate-100">
                                    <td className="td"><input type="checkbox" aria-label={`Select ${p.title}`} className="h-4 w-4 accent-brand-700" checked={selected.includes(p.id)} onChange={e => setSelected(s => e.target.checked ? [...s, p.id] : s.filter(i => i !== p.id))} /></td>
                                    <td className="td max-w-[260px]">
                                        <div className="truncate font-bold text-ink" title={p.title}>{p.title}</div>
                                        <div className="text-xs text-slate-400">{p.ad_id ? `#${p.ad_id} · ` : ''}{p.city} · {formatDate(p.created_at)}</div>
                                    </td>
                                    <td className="td">
                                        <div>{p.owner?.full_name || 'Unknown'}</div>
                                        <div className="text-xs text-slate-400">{p.owner?.email}</div>
                                    </td>
                                    <td className="td whitespace-nowrap font-semibold">{formatPrice(p.price)}</td>
                                    <td className="td"><StatusBadge status={p.status} /></td>
                                    <td className="td">
                                        <div className="flex flex-wrap gap-1.5">
                                            <Link to={`/properties/${p.id}`} className="btn-outline btn-sm" aria-label="View"><Eye className="h-4 w-4" /></Link>
                                            <Link to={`/admin/properties/edit/${p.id}`} className="btn-outline btn-sm" aria-label="Edit"><Pencil className="h-4 w-4" /></Link>
                                            {p.status === 'trashed' && <button onClick={() => update(p.id, { status: (p as { previous_status?: string }).previous_status || 'pending' }, 'Listing restored.')} className="btn-primary btn-sm"><RotateCcw className="h-4 w-4" /> Restore</button>}
                                            {p.status !== 'approved' && p.status !== 'trashed' && <button onClick={() => update(p.id, { status: 'approved', rejection_reason: null, published_at: new Date().toISOString() }, 'Listing approved.')} className="btn-primary btn-sm">Approve</button>}
                                            {p.status === 'approved' && (
                                                <>
                                                    <button onClick={() => update(p.id, { is_featured: !p.is_featured }, p.is_featured ? 'Removed from featured.' : 'Marked as featured.')} className="btn-outline btn-sm">{p.is_featured ? 'Unfeature' : 'Feature'}</button>
                                                    <button onClick={() => update(p.id, { is_verified: !p.is_verified }, p.is_verified ? 'Verification removed.' : 'Marked as verified.')} className="btn-outline btn-sm">{p.is_verified ? 'Unverify' : 'Verify'}</button>
                                                </>
                                            )}
                                            {(p.status === 'pending' || p.status === 'approved') && <button onClick={() => reject(p)} className="btn-outline btn-sm !text-red-600">{p.status === 'approved' ? 'Revoke' : 'Reject'}</button>}
                                            <button onClick={() => remove(p)} className="btn-outline btn-sm !text-red-600" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </>
    );
}
