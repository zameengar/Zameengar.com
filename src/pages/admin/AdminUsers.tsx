import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Settings2, Trash2, BadgeCheck, Download } from 'lucide-react';
import { PageHeader, Spinner, StatusBadge, Avatar, EmptyState } from '../../components/ui/bits';
import { Modal } from '../../components/ui/Modal';
import { useAuth } from '../../contexts/AuthContext';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../lib/format';
import { downloadCSV, toCSV, useSettings } from '../../lib/features';
import { ROLES, roleLabel } from '../../lib/roles';
import type { Profile } from '../../lib/types';

type Row = Profile & { photo_limit_override?: number | null; is_verified_agency?: boolean };

const optional = (v: string) => (v.trim() === '' ? null : Math.max(0, parseInt(v, 10) || 0));

function ManageUser({ user, isSelf, onClose, onSaved }: { user: Row; isSelf: boolean; onClose: () => void; onSaved: () => void }) {
    const { toast } = useUI();
    const settings = useSettings();
    const [role, setRole] = useState(user.role || 'user');
    const [status, setStatus] = useState(user.status || 'active');
    const [type, setType] = useState(user.account_type || 'user');
    const [listings, setListings] = useState(user.property_limit_override?.toString() ?? '');
    const [photos, setPhotos] = useState(user.photo_limit_override?.toString() ?? '');
    const [verified, setVerified] = useState(!!user.is_verified_agency);
    const [busy, setBusy] = useState(false);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        const changes: Record<string, unknown> = { account_type: type, property_limit_override: optional(listings) };
        if (!isSelf) Object.assign(changes, { role, status });
        // These columns exist only after migration 0011
        if ('photo_limit_override' in user) Object.assign(changes, { photo_limit_override: optional(photos), is_verified_agency: verified });
        const { data, error } = await supabase.from('profiles').update(changes).eq('id', user.id).select('id');
        setBusy(false);
        if (error || !data?.length) return toast(error?.message ?? 'Update was not permitted.', 'error');
        toast('User updated.');
        onSaved();
    };

    return (
        <Modal title={user.full_name || user.email || 'User'} onClose={onClose}>
            <form onSubmit={save} className="space-y-4">
                <label className="block"><span className="label">Role</span>
                    <select className="input" value={role} disabled={isSelf} onChange={e => setRole(e.target.value)}>
                        {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                    <span className="mt-1 block text-xs text-slate-500">{isSelf ? 'You cannot change your own role.' : ROLES.find(r => r.value === role)?.hint}</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                    <label className="block"><span className="label">Status</span>
                        <select className="input" value={status} disabled={isSelf} onChange={e => setStatus(e.target.value)}>
                            <option value="active">Active</option>
                            <option value="suspended">Suspended</option>
                        </select>
                    </label>
                    <label className="block"><span className="label">Account type</span>
                        <select className="input" value={type} onChange={e => setType(e.target.value)}>
                            <option value="user">Individual</option>
                            <option value="dealer">Dealer</option>
                            <option value="agency">Agency</option>
                        </select>
                    </label>
                    <label className="block"><span className="label">Listing limit</span>
                        <input className="input" type="number" min={0} value={listings} onChange={e => setListings(e.target.value)} placeholder={`Default (${settings.property_listing_limit ?? '5'})`} />
                    </label>
                    <label className="block"><span className="label">Photos per listing</span>
                        <input className="input" type="number" min={0} value={photos} onChange={e => setPhotos(e.target.value)} placeholder={`Default (${settings.max_images ?? '10'})`} />
                    </label>
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={verified} onChange={e => setVerified(e.target.checked)} /> Verified agency / dealer badge
                </label>
                <div className="flex justify-end gap-2">
                    <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
                </div>
            </form>
        </Modal>
    );
}

export default function AdminUsers() {
    const { profile } = useAuth();
    const { toast, prompt } = useUI();
    const [users, setUsers] = useState<Row[] | null>(null);
    const [query, setQuery] = useState('');
    const [role, setRole] = useState('');
    const [managing, setManaging] = useState<Row | null>(null);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
        if (error) toast(error.message, 'error');
        setUsers((data ?? []) as Row[]);
    }, [toast]);

    useEffect(() => { load(); }, [load]);

    const remove = async (u: Row) => {
        const typed = await prompt({ title: 'Delete user permanently?', message: `${u.email}: the account and all of its listings are removed. This cannot be undone. Type DELETE to confirm.`, input: { label: 'Confirmation' }, confirmLabel: 'Delete user', danger: true });
        if (typed === null) return;
        if (typed.trim() !== 'DELETE') return toast('Not deleted: you did not type DELETE.', 'info');
        const { error } = await supabase.rpc('admin_delete_user', { target: u.id });
        if (error) return toast(error.message, 'error');
        toast('User deleted.');
        load();
    };

    const needle = query.trim().toLowerCase();
    const shown = (users ?? []).filter(u => (!needle || `${u.full_name} ${u.email} ${u.phone}`.toLowerCase().includes(needle)) && (!role || (u.role || 'user') === role));

    return (
        <>
            <PageHeader title="Users & roles" text={users ? `${users.length} registered` : undefined} action={
                <div className="flex flex-wrap gap-2">
                    <input className="input !w-56" placeholder="Search name, email, phone" aria-label="Search users" value={query} onChange={e => setQuery(e.target.value)} />
                    <select className="input !w-auto" aria-label="Filter by role" value={role} onChange={e => setRole(e.target.value)}>
                        <option value="">All roles</option>
                        {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                    <button className="btn-outline" disabled={!shown.length} onClick={() => downloadCSV('users.csv', toCSV(shown as unknown as Record<string, unknown>[], ['full_name', 'email', 'phone', 'city', 'role', 'account_type', 'status', 'created_at']))}>
                        <Download className="h-4 w-4" /> Export
                    </button>
                </div>
            } />
            {!users ? <Spinner /> : !shown.length ? <EmptyState title="No users found" /> : (
                <div className="card overflow-x-auto">
                    <table className="w-full min-w-[760px] text-sm">
                        <thead className="bg-slate-50">
                            <tr>{['User', 'Role', 'Type', 'Status', 'Joined', 'Actions'].map(h => <th key={h} className="th">{h}</th>)}</tr>
                        </thead>
                        <tbody>
                            {shown.map(u => (
                                <tr key={u.id} className="border-t border-slate-100">
                                    <td className="td">
                                        <div className="flex items-center gap-3">
                                            <Avatar name={u.full_name} url={u.avatar_url} className="h-9 w-9 text-sm" />
                                            <div>
                                                <Link to={`/users/${u.id}`} className="flex items-center gap-1 font-bold text-ink hover:text-brand-700">
                                                    {u.full_name || '(No name)'}{u.is_verified_agency && <BadgeCheck className="h-4 w-4 text-brand-600" />}
                                                </Link>
                                                <div className="text-xs text-slate-400">{u.email}{u.phone && ` · ${u.phone}`}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="td"><span className={`badge ${u.role === 'admin' ? 'bg-purple-100 text-purple-700' : u.role === 'moderator' || u.role === 'editor' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>{roleLabel(u.role)}</span></td>
                                    <td className="td capitalize">{u.account_type === 'user' || !u.account_type ? 'Individual' : u.account_type}</td>
                                    <td className="td"><StatusBadge status={u.status || 'active'} /></td>
                                    <td className="td whitespace-nowrap">{formatDate(u.created_at)}</td>
                                    <td className="td">
                                        <div className="flex gap-1.5">
                                            <button onClick={() => setManaging(u)} className="btn-outline btn-sm"><Settings2 className="h-4 w-4" /> Manage</button>
                                            {u.role !== 'admin' && <button onClick={() => remove(u)} className="btn-outline btn-sm !text-red-600" aria-label={`Delete ${u.email}`}><Trash2 className="h-4 w-4" /></button>}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {managing && <ManageUser user={managing} isSelf={managing.id === profile?.id} onClose={() => setManaging(null)} onSaved={() => { setManaging(null); load(); }} />}
        </>
    );
}
