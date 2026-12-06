import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ExternalLink } from 'lucide-react';
import { Avatar, PageHeader } from '../../components/ui/bits';
import { PasswordInput } from '../../components/AuthShell';
import { useAuth } from '../../contexts/AuthContext';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { isValidPhone } from '../../lib/format';
import { uploadFile, validateImage } from '../../lib/properties';
import { useCities } from '../../lib/hooks';

export default function ProfileSettings() {
    const { profile, refreshProfile } = useAuth();
    const { toast } = useUI();
    const cities = useCities();
    const [form, setForm] = useState({ full_name: '', phone: '', city: '', bio: '', account_type: 'user' });
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [password, setPassword] = useState('');

    useEffect(() => {
        if (!profile) return;
        setForm({
            full_name: profile.full_name ?? '',
            phone: profile.phone ?? '',
            city: profile.city ?? '',
            bio: profile.bio ?? '',
            account_type: profile.account_type ?? 'user',
        });
    }, [profile]);

    if (!profile) return null;

    const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setForm(f => ({ ...f, [key]: e.target.value }));

    const update = async (changes: Record<string, unknown>, success: string) => {
        const { error } = await supabase.from('profiles').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', profile.id);
        if (error) return toast(error.message, 'error');
        await refreshProfile();
        toast(success);
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (form.full_name.trim().length < 3) return toast('Name must be at least 3 characters.', 'error');
        if (form.phone.trim() && !isValidPhone(form.phone)) return toast('Please enter a valid phone number.', 'error');
        setSaving(true);
        await update({
            full_name: form.full_name.trim(),
            phone: form.phone.trim() || null,
            city: form.city || null,
            bio: form.bio.trim() || null,
            account_type: form.account_type,
        }, 'Profile updated.');
        setSaving(false);
    };

    const changeAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const problem = validateImage(file);
        if (problem) return toast(problem, 'error');
        setUploading(true);
        try {
            const { url } = await uploadFile('avatars', profile.id, file);
            await update({ avatar_url: url }, 'Photo updated.');
        } catch (err) {
            toast(`Upload failed: ${(err as Error).message}`, 'error');
        }
        setUploading(false);
    };

    const changePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return toast(error.message, 'error');
        setPassword('');
        toast('Password changed.');
    };

    return (
        <div className="mx-auto max-w-2xl space-y-5">
            <PageHeader title="My profile" text="This is what buyers see."
                action={<Link to={`/users/${profile.id}`} className="btn-outline"><ExternalLink className="h-4 w-4" /> Public profile</Link>} />

            <div className="card flex items-center gap-5 p-5">
                <Avatar name={profile.full_name} url={profile.avatar_url} className="h-20 w-20 text-3xl" />
                <div>
                    <label className="btn-outline cursor-pointer">
                        <Camera className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Change photo'}
                        <input type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={changeAvatar} />
                    </label>
                    <p className="mt-1 text-xs text-slate-400">{profile.email}</p>
                </div>
            </div>

            <form onSubmit={save} className="card space-y-4 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                    <label><span className="label">Full name</span><input className="input" required value={form.full_name} onChange={set('full_name')} /></label>
                    <label><span className="label">Phone / WhatsApp</span><input className="input" type="tel" placeholder="0300-1234567" value={form.phone} onChange={set('phone')} /></label>
                    <label><span className="label">City</span>
                        <select className="input" value={form.city} onChange={set('city')}>
                            <option value="">Not specified</option>
                            {(form.city && !cities.includes(form.city) ? [form.city, ...cities] : cities).map(c => <option key={c}>{c}</option>)}
                        </select>
                    </label>
                    <label><span className="label">Account type</span>
                        <select className="input" value={form.account_type} onChange={set('account_type')}>
                            <option value="user">Individual</option>
                            <option value="dealer">Dealer</option>
                            <option value="agency">Agency</option>
                        </select>
                    </label>
                </div>
                <label className="block"><span className="label">About you</span><textarea className="input" rows={4} maxLength={600} value={form.bio} onChange={set('bio')} /></label>
                <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save profile'}</button>
            </form>

            <form onSubmit={changePassword} className="card space-y-4 p-5">
                <h2 className="text-lg font-extrabold">Change password</h2>
                <PasswordInput label="New password" autoComplete="new-password" value={password} onChange={setPassword} />
                <button type="submit" className="btn-dark">Update password</button>
            </form>
        </div>
    );
}
