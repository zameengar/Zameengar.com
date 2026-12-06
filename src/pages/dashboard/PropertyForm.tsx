import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, Trash2, Star, ArrowLeft, ArrowRight, Ban } from 'lucide-react';
import { EmptyState, PageHeader, Spinner } from '../../components/ui/bits';
import { useAuth } from '../../contexts/AuthContext';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { AREA_UNITS, DEFAULT_LISTING_LIMIT, FEATURE_GROUPS, MAX_IMAGES, MAX_IMAGE_MB, PROPERTY_TYPES, RESIDENTIAL_TYPES } from '../../lib/constants';
import { formatPrice, isValidPhone, sortedImages } from '../../lib/format';
import { useCities, useLocalities } from '../../lib/hooks';
import { useCustomFields, useSettings } from '../../lib/features';
import { can, isStaff } from '../../lib/roles';
import { removeStoredImages, uploadPropertyImage, validateImage } from '../../lib/properties';
import type { Property, PropertyImage } from '../../lib/types';

const EMPTY = {
    purpose: 'Sale', property_type: 'House', listed_by_type: 'owner', title: '', description: '',
    city: '', area: '', society: '', block: '', address: '',
    price: '', price_period: 'Month', area_value: '', area_unit: 'Marla',
    bedrooms: '', bathrooms: '', floors: '', parking_spaces: '', year_built: '', furnished: '',
};
type Form = typeof EMPTY;

interface Photo {
    key: string;
    url: string;
    file?: File;
    saved?: PropertyImage;
}

const optionalInt = (value: string) => (value === '' ? null : Math.max(0, parseInt(value, 10)));

function Section({ step, title, children }: { step: number; title: string; children: React.ReactNode }) {
    return (
        <section className="card p-5 sm:p-6">
            <h2 className="mb-5 flex items-center gap-3 text-lg font-extrabold">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-700 text-sm text-white">{step}</span> {title}
            </h2>
            <div className="space-y-4">{children}</div>
        </section>
    );
}

export default function PropertyForm() {
    const { id } = useParams();
    const editing = !!id;
    const navigate = useNavigate();
    const { profile, refreshProfile } = useAuth();
    const { toast } = useUI();
    const cities = useCities();
    const customFields = useCustomFields();
    const [customValues, setCustomValues] = useState<Record<string, string>>({});

    const [form, setForm] = useState<Form>(EMPTY);
    const [phone, setPhone] = useState('');
    const [features, setFeatures] = useState<string[]>([]);
    const [custom, setCustom] = useState('');
    const [photos, setPhotos] = useState<Photo[]>([]);
    const [removed, setRemoved] = useState<PropertyImage[]>([]);
    const [original, setOriginal] = useState<Property | null>(null);
    const [blocked, setBlocked] = useState<{ title: string; text: string } | null>(null);
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState('');

    const isAdmin = can(profile, 'listings');
    const settings = useSettings();
    // Staff are not held to the member limits
    const maxPhotos = isAdmin ? 50 : (profile as { photo_limit_override?: number | null } | null)?.photo_limit_override
        ?? (Number(settings.max_images) || MAX_IMAGES);
    const maxMB = Number(settings.max_image_mb) || MAX_IMAGE_MB;
    const [owners, setOwners] = useState<{ id: string; full_name: string | null; email: string | null }[]>([]);
    const [ownerId, setOwnerId] = useState('');
    useEffect(() => {
        if (!id && isAdmin) supabase.from('profiles').select('id, full_name, email').order('full_name').then(({ data }) => setOwners(data ?? []));
    }, [id, isAdmin]);
    const profileId = profile?.id;
    const listPath = isAdmin ? '/admin/properties' : isStaff(profile) ? '/admin/add-property' : '/dashboard/properties';

    useEffect(() => {
        if (!profile) return;
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setBlocked(null);
            setPhone(profile.phone ?? '');

            if (!isAdmin && profile.status === 'suspended') {
                setBlocked({ title: 'Account suspended', text: 'You cannot post or edit listings. Please contact support.' });
                return;
            }

            if (id) {
                const { data } = await supabase.from('properties')
                    .select('*, property_images(id, image_url, storage_path, is_primary, sort_order), property_features(feature_name)')
                    .eq('id', id).maybeSingle();
                if (cancelled) return;
                const property = data as Property | null;
                if (!property || (!isAdmin && property.owner_id !== profile.id)) {
                    setBlocked({ title: 'Property not found', text: 'It does not exist or you are not allowed to edit it.' });
                    return;
                }
                setOriginal(property);
                const values = { ...EMPTY };
                for (const key of Object.keys(EMPTY) as (keyof Form)[]) {
                    const value = (property as unknown as Record<string, unknown>)[key];
                    if (value !== null && value !== undefined) values[key] = String(value);
                }
                setForm(values);
                setCustomValues(property.custom_values ?? {});
                setFeatures(property.property_features?.map(f => f.feature_name) ?? []);
                setPhotos(sortedImages(property.property_images).map(i => ({ key: i.id!, url: i.image_url, saved: i })));
                return;
            }

            // New listing: check the posting limit (staff with listing rights have none)
            const [setting, mine] = await Promise.all([
                supabase.from('platform_settings').select('value').eq('key', 'property_listing_limit').maybeSingle(),
                supabase.from('properties').select('id', { count: 'exact', head: true }).eq('owner_id', profile.id).not('status', 'in', '(sold,trashed)'),
            ]);
            if (cancelled) return;
            const limit = profile.property_limit_override ?? (parseInt(setting.data?.value ?? '', 10) || DEFAULT_LISTING_LIMIT);
            if (!isAdmin && (mine.count ?? 0) >= limit) {
                setBlocked({ title: 'Listing limit reached', text: `You can have up to ${limit} active listings. Delete one, mark one as sold, or contact us for a higher limit.` });
                return;
            }
            setForm({ ...EMPTY, listed_by_type: profile.account_type && profile.account_type !== 'user' ? profile.account_type : 'owner', city: profile.city ?? '' });
            setFeatures([]);
            setPhotos([]);
        };

        load().finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
        // Only reload when the listing or the signed-in user changes, so profile refreshes keep the form intact
    }, [id, profileId]); // eslint-disable-line react-hooks/exhaustive-deps

    const set = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setForm(f => ({ ...f, [key]: e.target.value }));

    const localities = useLocalities(form.city);
    const residential = RESIDENTIAL_TYPES.includes(form.property_type);
    const built = residential || form.property_type === 'Commercial';

    const addPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        const problems = files.map(file => validateImage(file, maxMB)).filter(Boolean);
        if (problems.length) toast(problems[0]!, 'error');
        const valid = files.filter(f => !validateImage(f, maxMB));
        const room = Math.max(0, maxPhotos - photos.length);
        if (valid.length > room) toast(`Only ${maxPhotos} photos are allowed per property.`, 'info');
        setPhotos(current => [...current, ...valid.slice(0, room).map(file => ({ key: `${file.name}-${Math.random()}`, url: URL.createObjectURL(file), file }))]);
    };

    const removePhoto = (photo: Photo) => {
        if (photo.saved) setRemoved(r => [...r, photo.saved!]);
        else URL.revokeObjectURL(photo.url);
        setPhotos(current => current.filter(p => p.key !== photo.key));
    };

    const move = (index: number, to: number) => setPhotos(current => {
        if (to < 0 || to >= current.length) return current;
        const next = [...current];
        next.splice(to, 0, ...next.splice(index, 1));
        return next;
    });

    const toggleFeature = (name: string) =>
        setFeatures(f => (f.includes(name) ? f.filter(x => x !== name) : [...f, name]));

    const addCustom = () => {
        const name = custom.trim();
        if (name && !features.includes(name)) setFeatures(f => [...f, name]);
        setCustom('');
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!profile) return;
        if (form.title.trim().length < 10) return toast('Title must be at least 10 characters long.', 'error');
        if (!(Number(form.price) > 0)) return toast('Price must be greater than zero.', 'error');
        if (!(Number(form.area_value) > 0)) return toast('Area must be greater than zero.', 'error');
        if (!editing && !isValidPhone(phone)) return toast('Please enter a valid contact phone number.', 'error');
        if (!photos.length) return toast('Please add at least one photo.', 'error');

        setStatus('Saving details…');
        const payload: Record<string, unknown> = {
            purpose: form.purpose,
            property_type: form.property_type,
            listed_by_type: form.listed_by_type,
            title: form.title.trim(),
            description: form.description.trim(),
            city: form.city,
            area: form.area.trim() || null,
            society: form.society.trim() || null,
            block: form.block.trim() || null,
            address: form.address.trim() || null,
            price: Number(form.price),
            price_period: form.purpose === 'Rent' ? form.price_period : null,
            area_value: Number(form.area_value),
            area_unit: form.area_unit,
            bedrooms: residential ? optionalInt(form.bedrooms) : null,
            bathrooms: built ? optionalInt(form.bathrooms) : null,
            floors: built ? optionalInt(form.floors) : null,
            parking_spaces: built ? optionalInt(form.parking_spaces) : null,
            year_built: built ? optionalInt(form.year_built) : null,
            furnished: built && form.furnished !== '' ? form.furnished === 'true' : null,
        };

        if (customFields.length) payload.custom_values = Object.fromEntries(Object.entries(customValues).filter(([, v]) => v.trim()));

        let propertyId = id;
        let live = false;
        if (editing) {
            payload.updated_at = new Date().toISOString();
            // A corrected listing goes back into the review queue
            if (!isAdmin && original?.status === 'rejected') Object.assign(payload, { status: 'pending', rejection_reason: null });
            const { data, error } = await supabase.from('properties').update(payload).eq('id', id).select('id');
            if (error || !data?.length) {
                setStatus('');
                return toast(`Could not update: ${error?.message ?? 'permission denied'}`, 'error');
            }
        } else {
            // Staff listings go live; for members the database decides (review can be switched off)
            const { data, error } = await supabase.from('properties')
                .insert({ ...payload, owner_id: ownerId || profile.id, status: isAdmin ? 'approved' : 'pending' }).select('id, status').single();
            if (error || !data) {
                setStatus('');
                return toast(`Could not save the property: ${error?.message ?? 'unknown error'}`, 'error');
            }
            propertyId = data.id;
            live = data.status === 'approved';
        }

        const failures: string[] = [];

        if (!editing && !ownerId && phone.trim() !== (profile.phone ?? '')) {
            await supabase.from('profiles').update({ phone: phone.trim() }).eq('id', profile.id);
            refreshProfile();
        }

        if (editing) await supabase.from('property_features').delete().eq('property_id', propertyId);
        if (features.length) {
            const { error } = await supabase.from('property_features').insert(features.map(f => ({ property_id: propertyId, feature_name: f })));
            if (error) failures.push(`Amenities: ${error.message}`);
        }

        if (removed.length) {
            await removeStoredImages(removed.map(i => i.storage_path!).filter(Boolean));
            await supabase.from('property_images').delete().in('id', removed.map(i => i.id!));
        }

        for (const [index, photo] of photos.entries()) {
            setStatus(`Saving photo ${index + 1} of ${photos.length}…`);
            try {
                if (photo.file) await uploadPropertyImage(propertyId!, photo.file, index, index === 0);
                else if (photo.saved) {
                    const { error } = await supabase.from('property_images').update({ sort_order: index, is_primary: index === 0 }).eq('id', photo.saved.id);
                    if (error) throw error;
                }
            } catch (err) {
                failures.push(`Photo ${index + 1}: ${(err as Error).message}`);
            }
        }

        setStatus('');
        if (failures.length) toast(`Saved, but with problems. ${failures.join('; ')}`, 'error');
        else toast(editing ? 'Changes saved.' : live ? 'Property published.' : 'Property submitted. It will appear once our team approves it.');
        navigate(listPath);
    };

    if (loading) return <Spinner />;
    if (blocked) {
        return <EmptyState icon={Ban} title={blocked.title} text={blocked.text} action={<Link to={listPath} className="btn-primary">Go to properties</Link>} />;
    }

    const text = (key: keyof Form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
        <label className="block"><span className="label">{label}</span>
            <input className="input" value={form[key]} onChange={set(key)} {...props} />
        </label>
    );
    const select = (key: keyof Form, label: string, options: [string, string][], props: React.SelectHTMLAttributes<HTMLSelectElement> = {}) => (
        <label className="block"><span className="label">{label}</span>
            <select className="input" value={form[key]} onChange={set(key)} {...props}>
                {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
        </label>
    );
    const same = (list: string[]): [string, string][] => list.map(v => [v, v]);
    const cityOptions = form.city && !cities.includes(form.city) ? [form.city, ...cities] : cities;
    const known = Object.values(FEATURE_GROUPS).flat();

    return (
        <div className="mx-auto max-w-3xl">
            <PageHeader title={editing ? 'Edit property' : 'Add a property'} text={editing ? original?.title : 'Complete listings get more responses.'} />
            <form onSubmit={submit} className="space-y-5">
                {!editing && isAdmin && owners.length > 0 && (
                    <label className="card block p-5">
                        <span className="label">Post on behalf of</span>
                        <select className="input" value={ownerId} onChange={e => setOwnerId(e.target.value)}>
                            <option value="">Myself</option>
                            {owners.filter(o => o.id !== profile?.id).map(o => <option key={o.id} value={o.id}>{o.full_name || 'No name'} ({o.email})</option>)}
                        </select>
                    </label>
                )}
                <Section step={1} title="Purpose & location">
                    <div className="grid gap-4 sm:grid-cols-3">
                        {select('purpose', 'Purpose', [['Sale', 'Sell'], ['Rent', 'Rent out']])}
                        {select('property_type', 'Property type', same(PROPERTY_TYPES))}
                        {select('listed_by_type', 'Listed by', [['owner', 'Owner'], ['dealer', 'Dealer'], ['agency', 'Agency']])}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {select('city', 'City *', [['', 'Select a city'], ...same(cityOptions)], { required: true })}
                        {text('area', 'Area / locality', { placeholder: localities.length ? 'Type to search localities' : 'e.g. Gulberg', list: 'locality-options' })}
                        <datalist id="locality-options">{localities.map(l => <option key={l} value={l} />)}</datalist>
                        {text('society', 'Society', { placeholder: 'e.g. DHA Phase 5' })}
                        {text('block', 'Block / sector', { placeholder: 'e.g. Block C' })}
                    </div>
                    {text('address', 'Street address')}
                </Section>

                <Section step={2} title="Price & details">
                    {text('title', 'Title *', { required: true, minLength: 10, maxLength: 120, placeholder: 'e.g. 10 Marla brand new house in DHA' })}
                    <label className="block"><span className="label">Description</span>
                        <textarea className="input" rows={5} maxLength={4000} value={form.description} onChange={set('description')} placeholder="Condition, nearby places, payment terms…" />
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {text('price', `Price (PKR) * ${Number(form.price) > 0 ? `· ${formatPrice(form.price)}` : ''}`, { type: 'number', min: 1, required: true })}
                        {form.purpose === 'Rent' && select('price_period', 'Rent per', same(['Month', 'Year', 'Day']))}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        {text('area_value', 'Area *', { type: 'number', min: 0, step: 'any', required: true })}
                        {select('area_unit', 'Unit', same(AREA_UNITS))}
                    </div>
                    {built && (
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                            {residential && text('bedrooms', 'Bedrooms', { type: 'number', min: 0, max: 50 })}
                            {text('bathrooms', 'Bathrooms', { type: 'number', min: 0, max: 50 })}
                            {text('floors', 'Floors', { type: 'number', min: 0, max: 100 })}
                            {text('parking_spaces', 'Parking spaces', { type: 'number', min: 0, max: 1000 })}
                            {text('year_built', 'Year built', { type: 'number', min: 1900, max: new Date().getFullYear() + 1 })}
                            {select('furnished', 'Furnished', [['', 'Not specified'], ['true', 'Yes'], ['false', 'No']])}
                        </div>
                    )}
                </Section>

                {customFields.length > 0 && (
                    <section className="card p-5 sm:p-6">
                        <h2 className="mb-5 text-lg font-extrabold">More details</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {customFields.map(c => (
                                <label key={c.id} className="block"><span className="label">{c.name}</span>
                                    <input className="input" type={c.field_type} step="any" maxLength={200} value={customValues[c.id] ?? ''}
                                        onChange={e => setCustomValues(v => ({ ...v, [c.id]: e.target.value }))} />
                                </label>
                            ))}
                        </div>
                    </section>
                )}

                <Section step={3} title="Amenities">
                    {Object.entries(FEATURE_GROUPS).map(([group, names]) => (
                        <div key={group}>
                            <span className="label">{group}</span>
                            <div className="flex flex-wrap gap-2">
                                {names.map(name => (
                                    <button type="button" key={name} aria-pressed={features.includes(name)} onClick={() => toggleFeature(name)}
                                        className={features.includes(name) ? 'chip-on' : 'chip-off'}>{name}</button>
                                ))}
                            </div>
                        </div>
                    ))}
                    {features.some(f => !known.includes(f)) && (
                        <div className="flex flex-wrap gap-2">
                            {features.filter(f => !known.includes(f)).map(name => (
                                <button type="button" key={name} onClick={() => toggleFeature(name)} className="chip-on" title="Remove">{name} ×</button>
                            ))}
                        </div>
                    )}
                    <div className="flex gap-2">
                        <input className="input" placeholder="Add another amenity" aria-label="Custom amenity" value={custom} onChange={e => setCustom(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} />
                        <button type="button" onClick={addCustom} className="btn-dark">Add</button>
                    </div>
                </Section>

                <Section step={4} title={`Photos (${photos.length}/${maxPhotos})`}>
                    <p className="text-sm text-slate-500">The first photo is the cover. Use the arrows or the star to reorder.</p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {photos.map((photo, i) => (
                            <div key={photo.key} className="overflow-hidden rounded-xl border border-slate-200">
                                <div className="relative aspect-square bg-slate-100">
                                    <img src={photo.url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                                    {i === 0 && <span className="badge absolute left-2 top-2 bg-brand-700 text-white">Cover</span>}
                                </div>
                                <div className="flex justify-between p-1">
                                    <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Move left" className="p-1.5 disabled:opacity-30"><ArrowLeft className="h-4 w-4" /></button>
                                    <button type="button" onClick={() => move(i, 0)} disabled={i === 0} aria-label="Make cover" className="p-1.5 text-accent-500 disabled:opacity-30"><Star className="h-4 w-4" /></button>
                                    <button type="button" onClick={() => removePhoto(photo)} aria-label="Remove photo" className="p-1.5 text-red-600"><Trash2 className="h-4 w-4" /></button>
                                    <button type="button" onClick={() => move(i, i + 1)} disabled={i === photos.length - 1} aria-label="Move right" className="p-1.5 disabled:opacity-30"><ArrowRight className="h-4 w-4" /></button>
                                </div>
                            </div>
                        ))}
                        {photos.length < maxPhotos && (
                            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 text-center text-sm font-semibold text-slate-400 hover:border-brand-500 hover:text-brand-700">
                                <ImagePlus className="mb-2 h-8 w-8" /> Add photos
                                <input type="file" accept="image/*" multiple className="sr-only" onChange={addPhotos} />
                            </label>
                        )}
                    </div>
                </Section>

                {!editing && (
                    <Section step={5} title="Contact">
                        <label className="block"><span className="label">Phone number buyers will see *</span>
                            <input className="input" type="tel" required placeholder="0300-1234567" value={phone} onChange={e => setPhone(e.target.value)} />
                        </label>
                    </Section>
                )}

                <div className="flex justify-end gap-3">
                    <button type="button" onClick={() => navigate(listPath)} className="btn-outline">Cancel</button>
                    <button type="submit" disabled={!!status} className="btn-primary !px-8">
                        {status || (editing ? 'Save changes' : 'Submit property')}
                    </button>
                </div>
            </form>
        </div>
    );
}
