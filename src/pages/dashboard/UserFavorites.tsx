import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { PropertyCard } from '../../components/PropertyCard';
import { EmptyState, PageHeader, Spinner } from '../../components/ui/bits';
import { useAuth } from '../../contexts/AuthContext';
import { useFavorites } from '../../contexts/FavoritesContext';
import { supabase } from '../../lib/supabase';
import type { Property } from '../../lib/types';

export default function UserFavorites() {
    const { profile } = useAuth();
    const { isFavorite } = useFavorites();
    const [items, setItems] = useState<Property[] | null>(null);
    const userId = profile?.id;

    useEffect(() => {
        if (!userId) return;
        supabase.from('favorites')
            .select('property:properties(*, property_images(image_url, is_primary, sort_order))')
            .eq('user_id', userId).order('created_at', { ascending: false })
            .then(({ data }) => setItems((data ?? []).map(f => f.property as unknown as Property).filter(Boolean)));
    }, [userId]);

    if (!items) return <Spinner />;
    // Un-hearting a card removes it straight away
    const shown = items.filter(p => isFavorite(p.id));

    return (
        <>
            <PageHeader title="Saved properties" text={`${shown.length} saved`} />
            {!shown.length ? (
                <EmptyState icon={Heart} title="Nothing saved yet" text="Tap the heart on any listing to keep it here."
                    action={<Link to="/properties" className="btn-primary">Browse properties</Link>} />
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {shown.map(p => <PropertyCard key={p.id} property={p} />)}
                </div>
            )}
        </>
    );
}
