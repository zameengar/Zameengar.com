import { useCallback, useEffect, useState } from 'react';
import { Building, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader, Spinner, StatusBadge, EmptyState } from '../../components/ui/bits';
import { Modal } from '../../components/ui/Modal';
import { useUI } from '../../contexts/UIContext';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { formatPrice } from '../../lib/format';
import { uploadFile, validateImage } from '../../lib/properties';
import { useCities } from '../../lib/hooks';
import type { Project } from '../../lib/types';

const EMPTY = { name: '', developer: '', city: '', location: '', description: '', starting_price: '', contact_phone: '', image_url: '', is_active: true };

function ProjectForm({ project, onClose, onSaved }: { project: Project | null; onClose: () => void; onSaved: () => void }) {
    const { profile } = useAuth();
    const { toast } = useUI();
    const cities = useCities();
    const [form, setForm] = useState(() => ({
        ...EMPTY,
        ...(project && Object.fromEntries(Object.keys(EMPTY).map(k => [k, project[k as keyof Project] ?? '']))),
        is_active: project?.is_active ?? true,
    }) as typeof EMPTY);
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);

    const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setForm(f => ({ ...f, [key]: e.target.value }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            let image_url = form.image_url;
            // Project images live in the admin's own folder of the avatars bucket (public, owner-writable)
            if (file) image_url = (await uploadFile('avatars', profile!.id, file)).url;
            const payload = { ...form, image_url: image_url || null, starting_price: form.starting_price ? Number(form.starting_price) : null };
            const { error } = project
                ? await supabase.from('projects').update(payload).eq('id', project.id)
                : await supabase.from('projects').insert(payload);
            if (error) throw error;
            toast('Project saved.');
            onSaved();
        } catch (err) {
            toast((err as Error).message, 'error');
            setBusy(false);
        }
    };

    return (
        <Modal title={project ? 'Edit project' : 'New project'} onClose={onClose}>
            <form onSubmit={submit} className="space-y-3">
                <input className="input" required placeholder="Project name" aria-label="Project name" value={form.name} onChange={set('name')} />
                <input className="input" placeholder="Developer" aria-label="Developer" value={form.developer} onChange={set('developer')} />
                <div className="grid grid-cols-2 gap-3">
                    <select className="input" required aria-label="City" value={form.city} onChange={set('city')}>
                        <option value="">City</option>
                        {cities.map(c => <option key={c}>{c}</option>)}
                    </select>
                    <input className="input" placeholder="Location" aria-label="Location" value={form.location} onChange={set('location')} />
                </div>
                <textarea className="input" rows={3} placeholder="Description" aria-label="Description" value={form.description} onChange={set('description')} />
                <div className="grid grid-cols-2 gap-3">
                    <input className="input" type="number" min={0} placeholder="Starting price (PKR)" aria-label="Starting price" value={form.starting_price} onChange={set('starting_price')} />
                    <input className="input" type="tel" placeholder="Contact phone" aria-label="Contact phone" value={form.contact_phone} onChange={set('contact_phone')} />
                </div>
                <label className="block text-sm"><span className="label">Cover image</span>
                    <input type="file" accept="image/*" onChange={e => {
                        const f = e.target.files?.[0] ?? null;
                        const problem = f && validateImage(f);
                        if (problem) toast(problem, 'error');
                        else setFile(f);
                    }} />
                </label>
                <label className="flex items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} /> Visible on website
                </label>
                <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? 'Saving…' : 'Save project'}</button>
            </form>
        </Modal>
    );
}

export default function AdminProjects() {
    const { toast, confirm } = useUI();
    const [projects, setProjects] = useState<Project[] | null>(null);
    const [missing, setMissing] = useState(false);
    const [editing, setEditing] = useState<Project | null | undefined>(undefined);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from('projects').select('*').order('created_at', { ascending: false });
        setMissing(!!error);
        setProjects((data ?? []) as Project[]);
    }, []);

    useEffect(() => { load(); }, [load]);

    const remove = async (p: Project) => {
        if (!(await confirm({ title: 'Delete project?', message: p.name, danger: true, confirmLabel: 'Delete' }))) return;
        const { error } = await supabase.from('projects').delete().eq('id', p.id);
        if (error) return toast(error.message, 'error');
        load();
    };

    return (
        <>
            <PageHeader title="New projects" text="Shown on the public New Projects page."
                action={!missing && <button onClick={() => setEditing(null)} className="btn-primary"><Plus className="h-4 w-4" /> Add project</button>} />
            {!projects ? <Spinner /> : missing ? (
                <EmptyState icon={Building} title="Database update needed" text="Run supabase/migrations/0009_security_and_features.sql in the Supabase SQL editor to enable this page." />
            ) : !projects.length ? <EmptyState icon={Building} title="No projects yet" /> : (
                <div className="space-y-3">
                    {projects.map(p => (
                        <div key={p.id} className="card flex items-center gap-4 p-4">
                            <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">{p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" />}</div>
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-bold text-ink">{p.name}</div>
                                <div className="text-xs text-slate-500">{p.city}{p.starting_price ? ` · from ${formatPrice(p.starting_price)}` : ''}</div>
                            </div>
                            <StatusBadge status={p.is_active ? 'active' : 'suspended'} />
                            <button onClick={() => setEditing(p)} aria-label="Edit" className="btn-outline btn-sm"><Pencil className="h-4 w-4" /></button>
                            <button onClick={() => remove(p)} aria-label="Delete" className="btn-outline btn-sm !text-red-600"><Trash2 className="h-4 w-4" /></button>
                        </div>
                    ))}
                </div>
            )}
            {editing !== undefined && <ProjectForm project={editing} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); load(); }} />}
        </>
    );
}
