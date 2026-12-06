import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Database, Download } from 'lucide-react';
import { EmptyState, PageHeader, Spinner } from '../../components/ui/bits';
import { Modal } from '../../components/ui/Modal';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { uploadFile, validateImage } from '../../lib/properties';
import { formatDate } from '../../lib/format';
import { DB_UPDATE_HINT, downloadCSV, reloadCustomFields, toCSV } from '../../lib/features';

type Row = Record<string, unknown> & { id: string };

interface Field {
    key: string;
    label: string;
    type?: 'text' | 'textarea' | 'number' | 'date' | 'checkbox' | 'select' | 'image';
    options?: string[];
    required?: boolean;
    initial?: string | boolean | number;
    transform?: (value: string) => string;
}

interface Config {
    table: string;
    title: string;
    text: string;
    fields?: Field[]; // omit for read-only lists
    columns: [string, string][];
    csv?: string[];
}

const slugify = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const active: Field = { key: 'is_active', label: 'Active', type: 'checkbox', initial: true };

const CONFIGS = {
    pages: {
        table: 'pages', title: 'Custom pages', text: 'Your own pages at /pages/your-slug.',
        columns: [['title', 'Title'], ['slug', 'Slug'], ['show_in_footer', 'In footer'], ['is_published', 'Published']],
        fields: [{ key: 'title', label: 'Title', required: true }, { key: 'slug', label: 'Slug (address)', required: true, transform: slugify },
        { key: 'body', label: 'Content (blank line = new paragraph, "## " = heading, "- " = list)', type: 'textarea', required: true },
        { key: 'show_in_footer', label: 'Link in footer', type: 'checkbox', initial: true }, { key: 'is_published', label: 'Published', type: 'checkbox', initial: true }],
    },
    fields: {
        table: 'custom_fields', title: 'Custom listing fields', text: 'Extra fields shown on the property form and property page.',
        columns: [['name', 'Field name'], ['field_type', 'Type'], ['sort_order', 'Order'], ['is_active', 'Active']],
        fields: [{ key: 'name', label: 'Field name', required: true }, { key: 'field_type', label: 'Type', type: 'select', options: ['text', 'number', 'date'], initial: 'text' },
        { key: 'sort_order', label: 'Order', type: 'number', initial: 0 }, active],
    },
    subscribers: {
        table: 'subscribers', title: 'Newsletter subscribers', text: 'Export the list into your email tool to send newsletters.',
        columns: [['email', 'Email'], ['created_at', 'Joined']],
        csv: ['email', 'created_at'],
    },
} satisfies Record<string, Config>;

const show = (key: string, value: unknown) => {
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (value === null || value === undefined || value === '') return '—';
    return key === 'created_at' ? formatDate(String(value)) : String(value);
};

export default function AdminContent({ type }: { type: keyof typeof CONFIGS }) {
    const config: Config = CONFIGS[type];
    const { toast, confirm } = useUI();
    const [rows, setRows] = useState<Row[] | null>(null);
    const [missing, setMissing] = useState(false);
    const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from(config.table).select('*').order('created_at', { ascending: false });
        setMissing(!!error);
        setRows((data ?? []) as Row[]);
    }, [config.table]);

    useEffect(() => { setRows(null); setEditing(null); load(); }, [load]);

    const set = (key: string, value: unknown) => setEditing(e => ({ ...e, [key]: value }));

    const upload = async (key: string, file?: File) => {
        if (!file) return;
        const problem = validateImage(file);
        if (problem) return toast(problem, 'error');
        setBusy(true);
        try {
            set(key, (await uploadFile('property-images', type, file)).url);
        } catch (e) {
            toast((e as Error).message, 'error');
        }
        setBusy(false);
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const payload: Record<string, unknown> = {};
        for (const f of config.fields!) {
            let value = editing![f.key];
            if (typeof value === 'string') value = f.transform ? f.transform(value) : value.trim();
            if (f.required && (value === '' || value === undefined || value === null)) return toast(`${f.label} is required.`, 'error');
            payload[f.key] = value === '' ? null : f.type === 'number' && value !== null && value !== undefined ? Number(value) : value;
        }
        setBusy(true);
        const id = editing!.id as string | undefined;
        const { error } = id
            ? await supabase.from(config.table).update(payload).eq('id', id)
            : await supabase.from(config.table).insert(payload);
        setBusy(false);
        if (error) return toast(error.code === '23505' ? 'That name is already in use.' : error.message, 'error');
        reloadCustomFields();
        toast('Saved.');
        setEditing(null);
        load();
    };

    const remove = async (row: Row) => {
        if (!(await confirm({ title: 'Delete this item?', danger: true, confirmLabel: 'Delete' }))) return;
        const { error } = await supabase.from(config.table).delete().eq('id', row.id);
        if (error) return toast(error.code === '23503' ? 'This plan already has orders. Switch it off instead.' : error.message, 'error');
        reloadCustomFields();
        load();
    };

    const add = () => setEditing(Object.fromEntries(config.fields!.map(f => [f.key, f.initial ?? (f.type === 'checkbox' ? false : '')])));

    return (
        <>
            <PageHeader title={config.title} text={config.text} action={
                missing ? undefined : config.fields
                    ? <button onClick={add} className="btn-primary"><Plus className="h-4 w-4" /> Add</button>
                    : <button onClick={() => downloadCSV(`${config.table}.csv`, toCSV(rows ?? [], config.csv!))} disabled={!rows?.length} className="btn-primary"><Download className="h-4 w-4" /> Export CSV</button>
            } />

            {!rows ? <Spinner /> : missing ? <EmptyState icon={Database} title="Database update needed" text={DB_UPDATE_HINT} />
                : !rows.length ? <EmptyState title="Nothing here yet" /> : (
                    <div className="card overflow-x-auto">
                        <table className="w-full min-w-[560px] text-sm">
                            <thead className="bg-slate-50"><tr>{config.columns.map(c => <th key={c[0]} className="th">{c[1]}</th>)}<th className="th">Actions</th></tr></thead>
                            <tbody>
                                {rows.map(row => (
                                    <tr key={row.id} className="border-t border-slate-100">
                                        {config.columns.map(([key]) => <td key={key} className="td max-w-[220px] truncate">{show(key, row[key])}</td>)}
                                        <td className="td">
                                            <div className="flex gap-1.5">
                                                {config.fields && <button onClick={() => setEditing({ ...row, ...Object.fromEntries(config.fields!.map(f => [f.key, row[f.key] ?? ''])) })} className="btn-outline btn-sm" aria-label="Edit"><Pencil className="h-4 w-4" /></button>}
                                                <button onClick={() => remove(row)} className="btn-outline btn-sm !text-red-600" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

            {editing && (
                <Modal title={editing.id ? 'Edit' : 'Add new'} onClose={() => setEditing(null)}>
                    <form onSubmit={save} className="space-y-4">
                        {config.fields!.map(f => f.type === 'checkbox' ? (
                            <label key={f.key} className="flex items-center gap-2 text-sm font-semibold">
                                <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={!!editing[f.key]} onChange={e => set(f.key, e.target.checked)} /> {f.label}
                            </label>
                        ) : (
                            <label key={f.key} className="block">
                                <span className="label">{f.label}</span>
                                {f.type === 'textarea' ? <textarea className="input" rows={f.key === 'body' ? 10 : 3} value={String(editing[f.key] ?? '')} onChange={e => set(f.key, e.target.value)} />
                                    : f.type === 'select' ? <select className="input" value={String(editing[f.key])} onChange={e => set(f.key, e.target.value)}>{f.options!.map(o => <option key={o}>{o}</option>)}</select>
                                        : f.type === 'image' ? (
                                            <>
                                                {!!editing[f.key] && <img src={String(editing[f.key])} alt="" className="mb-2 max-h-32 w-full rounded-xl object-cover" />}
                                                <input type="file" accept="image/*" className="input" onChange={e => upload(f.key, e.target.files?.[0])} />
                                            </>
                                        ) : <input className="input" type={f.type ?? 'text'} step="any" value={String(editing[f.key] ?? '')} onChange={e => set(f.key, e.target.value)} />}
                            </label>
                        ))}
                        <div className="flex justify-end gap-2">
                            <button type="button" className="btn-outline" onClick={() => setEditing(null)}>Cancel</button>
                            <button className="btn-primary" disabled={busy}>{busy ? 'Please wait…' : 'Save'}</button>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}
