export type PropertyStatus = 'pending' | 'approved' | 'rejected' | 'sold' | 'trashed';

export interface PropertyImage {
    id?: string;
    image_url: string;
    storage_path?: string;
    is_primary: boolean;
    sort_order: number;
}

export interface Property {
    id: string;
    ad_id?: number;
    owner_id: string;
    title: string;
    description: string | null;
    purpose: 'Sale' | 'Rent';
    property_type: string;
    listed_by_type?: string;
    price: number;
    price_period?: string | null;
    city: string;
    area?: string | null;
    society?: string | null;
    block?: string | null;
    address?: string | null;
    area_value: number;
    area_unit: string;
    bedrooms: number | null;
    bathrooms: number | null;
    floors?: number | null;
    parking_spaces?: number | null;
    year_built?: number | null;
    furnished?: boolean | null;
    status: PropertyStatus;
    rejection_reason?: string | null;
    is_featured?: boolean;
    is_verified?: boolean;
    views_count?: number;
    trending_score?: number;
    custom_values?: Record<string, string> | null;
    created_at: string;
    property_images?: PropertyImage[];
    property_features?: { feature_name: string }[];
}

export interface Profile {
    id: string;
    full_name: string | null;
    email: string | null;
    phone: string | null;
    avatar_url: string | null;
    bio: string | null;
    city: string | null;
    role: string;
    status: string;
    account_type?: string;
    property_limit_override?: number | null;
    created_at: string;
}

export type PublicProfileData = Pick<Profile, 'id' | 'full_name' | 'avatar_url' | 'bio' | 'city' | 'phone' | 'account_type' | 'created_at'>;

/** Columns that are safe to show to signed-out visitors (never select email here). */
export const PUBLIC_PROFILE_COLUMNS = 'id, full_name, avatar_url, bio, city, phone, account_type, created_at';

export interface Project {
    id: string;
    name: string;
    developer: string | null;
    city: string;
    location: string | null;
    description: string | null;
    starting_price: number | null;
    image_url: string | null;
    contact_phone: string | null;
    is_active: boolean;
    created_at: string;
}
