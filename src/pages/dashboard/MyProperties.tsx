import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Trash2, Eye, CheckCircle2, RotateCcw, Building2, PlusCircle, Download, Upload } from 'lucide-react';
import { EmptyState, PageHeader, Spinner, StatusBadge } from '../../components/ui/bits';
import { useAuth } from '../../contexts/AuthContext';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { formatDate, formatPrice, primaryImage } from '../../lib/format';
import { deleteProperty, trashProperty } from '../../lib/properties';
import { downloadCSV, parseCSV, PROPERTY_CSV_COLUMNS, toCSV } from '../../lib/features';
import { AREA_UNITS, PROPERTY_TYPES } from '../../lib/constants';
import type { Property } from '../../lib/types';

export default function MyProperties() {
    const { profile } = useAuth();
    const { toast, confirm } = useUI();
    const [properties, setProperties] = useState<Property[] | null>(null);
    const [tab, setTab] = useState('');
    const userId = profile?.id;

    const load = useCallback(async () => {
        if (!userId) return;
        const { data, error } = await supabase.from('properties')
            .select('*, property_images(image_url, is_primary, sort_order)')
            .eq('owner_id', userId).order('created_at', { ascending: false });
        if (error) toast(`Could not load your properties: ${error.message}`, 'error');
        setProperties((data ?? []) as Property[]);
    }, [userId, toast]);

    useEffect(() => { load(); }, [load]);

    const remove = async (p: Property) => {
        const forever = p.status === 'trashed';
        if (!(await confirm({
            title: forever ? 'Delete forever?' : 'Move to recycle bin?',
            message: forever ? `“${p.title}” and its photos will be permanently removed.` : `“${p.title}” will be hidden. You can restore it from the recycle bin.`,
            confirmLabel: forever ? 'Delete forever' : 'Move to bin', danger: true,
        }))) return;
        try {
            if (!forever && await trashProperty(p.id)) toast('Moved to recycle bin.');
            else {
                if (!forever && !(await confirm({ title: 'Recycle bin unavailable', message: 'Delete this property permanently instead?', confirmLabel: 'Delete', danger: true }))) return;
                await deleteProperty(p.id);
                toast('Property deleted.');
            }
            load();
        } catch (e) {
            toast((e as Error).message, 'error');
        }
    };

    const changeStatus = async (p: Property, status: 'sold' | 'pending') => {
        const sold = status === 'sold';
        if (!(await confirm({
            title: sold ? `Mark as ${p.purpose === 'Rent' ? 'rented' : 'sold'}?` : 'Relist this property?',
            message: sold ? 'It will no longer appear in public search.' : 'It will be reviewed again before going live.',
        }))) return;
        const { error } = await supabase.from('properties').update({ status }).eq('id', p.id);
        if (error) return toast(error.message, 'error');
        toast(sold ? 'Marked as closed.' : 'Sent for review.');
        load();
    };

    const importCSV = async (file?: File) => {
        if (!file || !userId) return;
        const rows = parseCSV(await file.text()).slice(0, 100);
        let added = 0;
        const problems: string[] = [];
        for (const [index, r] of rows.entries()) {
            const type = PROPERTY_TYPES.find(t => t.toLowerCase() === r.property_type?.toLowerCase());
            const unit = AREA_UNITS.find(u => u.toLowerCase() === r.area_unit?.toLowerCase());
            const purpose = r.purpose?.toLowerCase() === 'rent' ? 'Rent' : r.purpose?.toLowerCase() === 'sale' ? 'Sale' : null;
            if (!r.title || r.title.length < 10 || !r.city || !(Number(r.price) > 0) || !(Number(r.area_value) > 0) || !type || !unit || !purpose) {
                problems.push(`Row ${index + 2}: missing or invalid values`);
                continue;
            }
            const { error } = await supabase.from('properties').insert({
                owner_id: userId, status: 'pending', title: r.title, description: r.description || '', purpose, property_type: type,
                price: Number(r.price), price_period: purpose === 'Rent' ? 'Month' : null, city: r.city, area: r.area || null,
                society: r.society || null, block: r.block || null, address: r.address || null, area_value: Number(r.area_value), area_unit: unit,
                bedrooms: parseInt(r.bedrooms, 10) || null, bathrooms: parseInt(r.bathrooms, 10) || null,
            });
            if (error) problems.push(`Row ${index + 2}: ${error.message}`);
            else added++;
        }
        if (problems.length) toast(`Imported ${added}. ${problems.slice(0, 3).join('; ')}`, 'error');
        else toast(rows.length ? `Imported ${added} listings for review. Add photos by editing each one.` : 'The file has no rows.', rows.length ? 'success' : 'error');
        load();
    };

    if (!properties) return <Spinner />;
    const live = properties.filter(p => p.status !== 'trashed');
    const shown = tab ? properties.filter(p => p.status === tab) : live;

    return (
        <>
            <PageHeader title="My properties" action={
                <div className="flex flex-wrap gap-2">
                    <button onClick={() => downloadCSV('my-properties.csv', toCSV(live as unknown as Record<string, unknown>[], PROPERTY_CSV_COLUMNS))} className="btn-outline"><Download className="h-4 w-4" /> Export CSV</button>
                    <label className="btn-outline cursor-pointer" title={`Columns: ${PROPERTY_CSV_COLUMNS.join(', ')}`}>
                        <Upload className="h-4 w-4" /> Import CSV
                        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={e => { importCSV(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                    <Link to="/dashboard/add-property" className="btn-primary"><PlusCircle className="h-4 w-4" /> Add property</Link>
                </div>
            } />
            <div className="mb-5 flex flex-wrap gap-2">
                {[['', 'All'], ['approved', 'Live'], ['pending', 'Pending'], ['rejected', 'Rejected'], ['sold', 'Sold / Rented'], ['trashed', 'Recycle bin']].map(([value, label]) => (
                    <button key={label} onClick={() => setTab(value)} className={tab === value ? 'chip-on' : 'chip-off'}>
                        {label} ({value ? properties.filter(p => p.status === value).length : live.length})
                    </button>
                ))}
            </div>

            {!shown.length ? <EmptyState icon={Building2} title="No properties here" /> : (
                <div className="space-y-3">
                    {shown.map(p => (
                        <div key={p.id} className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                            <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:w-32">
                                {primaryImage(p) && <img src={primaryImage(p)} alt="" className="h-full w-full object-cover" />}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <StatusBadge status={p.status} />
                                    {p.is_featured && <span className="badge bg-accent-400 text-ink">Featured</span>}
                                    <span className="text-xs text-slate-400">{p.ad_id ? `#${p.ad_id} · ` : ''}{formatDate(p.created_at)}</span>
                                </div>
                                <Link to={`/properties/${p.id}`} className="mt-1 block truncate font-bold text-ink hover:text-brand-700">{p.title}</Link>
                                <div className="text-sm text-slate-500">
                                    <b className="text-brand-800">{formatPrice(p.price)}</b> · {p.city}
                                    {p.views_count !== undefined && <span className="ml-2 inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {p.views_count}</span>}
                                </div>
                                {p.status === 'rejected' && p.rejection_reason && (
                                    <p className="mt-1 text-xs text-red-600">Reason: {p.rejection_reason}. Edit and save to resubmit.</p>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {p.status === 'trashed' ? (
                                    <>
                                        <button onClick={() => changeStatus(p, 'pending')} className="btn-outline btn-sm"><RotateCcw className="h-4 w-4" /> Restore</button>
                                        <button onClick={() => remove(p)} className="btn-outline btn-sm !text-red-600"><Trash2 className="h-4 w-4" /> Delete forever</button>
                                    </>
                                ) : (<>
                                {p.status === 'approved' && (
                                    <button onClick={() => changeStatus(p, 'sold')} className="btn-outline btn-sm"><CheckCircle2 className="h-4 w-4" /> Mark as {p.purpose === 'Rent' ? 'rented' : 'sold'}</button>
                                )}
                                {p.status === 'sold' && <button onClick={() => changeStatus(p, 'pending')} className="btn-outline btn-sm"><RotateCcw className="h-4 w-4" /> Relist</button>}
                                <Link to={`/dashboard/properties/edit/${p.id}`} className="btn-outline btn-sm"><Pencil className="h-4 w-4" /> Edit</Link>
                                <button onClick={() => remove(p)} className="btn-outline btn-sm !text-red-600" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                                </>)}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}
