import { supabase } from './supabase';
import { MAX_IMAGE_MB } from './constants';

const BUCKET = 'property-images';

export function validateImage(file: File, maxMB = MAX_IMAGE_MB): string | null {
    if (!file.type.startsWith('image/')) return `${file.name} is not an image.`;
    if (file.size > maxMB * 1024 * 1024) return `${file.name} is larger than ${maxMB} MB.`;
    return null;
}

/** Phone photos are often several MB; shrink them so uploads are quick and pages stay light. */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
    if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
    try {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!blob || blob.size >= file.size) return file;
        return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch {
        return file; // formats the browser cannot decode are uploaded unchanged
    }
}

export async function uploadFile(bucket: string, folder: string, original: File) {
    const file = await compressImage(original, bucket === 'avatars' ? 1200 : 1600);
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, { cacheControl: '3600' });
    if (error) throw error;
    return { path, url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl };
}

export async function uploadPropertyImage(propertyId: string, file: File, sortOrder: number, isPrimary: boolean) {
    const { path, url } = await uploadFile(BUCKET, propertyId, file);
    const { error } = await supabase.from('property_images').insert({
        property_id: propertyId,
        image_url: url,
        storage_path: path,
        sort_order: sortOrder,
        is_primary: isPrimary,
    });
    if (error) throw error;
}

export async function removeStoredImages(paths: string[]) {
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
}

/** Deletes a listing and the files that belong to it (rows alone would leave the photos behind). */
export async function deleteProperty(id: string) {
    const { data: images } = await supabase.from('property_images').select('storage_path').eq('property_id', id);
    // Files first: storage rules check that the listing still exists and belongs to you.
    await removeStoredImages((images ?? []).map(i => i.storage_path).filter(Boolean));
    const { data, error } = await supabase.from('properties').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('You do not have permission to delete this property.');
}

/** Moves a listing to the recycle bin. Returns false if the database does not support it yet. */
export async function trashProperty(id: string) {
    const { data, error } = await supabase.from('properties').update({ status: 'trashed' }).eq('id', id).select('status').maybeSingle();
    if (error) throw error;
    return data?.status === 'trashed';
}
