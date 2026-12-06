import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { PageHeader, Spinner } from '../../components/ui/bits';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { DEFAULT_LISTING_LIMIT } from '../../lib/constants';
import { reloadSettings } from '../../lib/features';

const FIELDS = [
    { key: 'property_listing_limit', label: 'Listing limit per user', type: 'number', hint: 'Maximum active listings. Individual users can be given a different limit on the Users page.' },
    { key: 'require_approval', label: 'New listings need approval', type: 'select', hint: 'Choose "No" to publish new listings immediately.' },
    { key: 'max_images', label: 'Photos allowed per listing', type: 'number', hint: 'Can be changed for one user on the Users page.' },
    { key: 'max_image_mb', label: 'Largest photo accepted (MB)', type: 'number', hint: 'Photos are also resized automatically before upload.' },
    { key: 'announcement_text', label: 'Announcement bar', type: 'text', hint: 'Shown at the top of the website. Leave empty to hide.' },
    { key: 'hero_title', label: 'Homepage headline', type: 'text', hint: 'Leave empty for the default.' },
    { key: 'hero_subtitle', label: 'Homepage sub-headline', type: 'text', hint: 'Leave empty for the default.' },
];

export default function AdminSettings() {
    const { toast } = useUI();
    const [values, setValues] = useState<Record<string, string> | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        supabase.from('platform_settings').select('key, value').then(({ data }) => setValues({
            property_listing_limit: String(DEFAULT_LISTING_LIMIT),
            require_approval: 'true', max_images: '10', max_image_mb: '15',
            ...Object.fromEntries((data ?? []).map(s => [s.key, s.value])),
        }));
    }, []);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        const { error } = await supabase.from('platform_settings').upsert(
            FIELDS.map(f => ({ key: f.key, value: (values![f.key] ?? '').trim(), updated_at: new Date().toISOString() })),
        );
        setSaving(false);
        reloadSettings();
        toast(error ? error.message : 'Settings saved.', error ? 'error' : 'success');
    };

    if (!values) return <Spinner />;

    return (
        <>
            <PageHeader title="Platform settings" />
            <form onSubmit={save} className="card max-w-2xl space-y-5 p-6">
                {FIELDS.map(f => {
                    const props = {
                        className: 'input', value: values[f.key] ?? '',
                        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues(v => ({ ...v, [f.key]: e.target.value })),
                    };
                    return (
                        <label key={f.key} className="block">
                            <span className="label">{f.label}</span>
                            {f.type === 'select' ? <select {...props} onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}><option value="true">Yes</option><option value="false">No</option></select>
                                : f.type === 'textarea' ? <textarea rows={4} {...props} /> : <input type={f.type} min={1} required={f.type === 'number'} {...props} />}
                            <span className="mt-1 block text-xs text-slate-500">{f.hint}</span>
                        </label>
                    );
                })}
                <button type="submit" disabled={saving} className="btn-primary"><Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save settings'}</button>
            </form>
        </>
    );
}
