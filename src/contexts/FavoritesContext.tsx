import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useUI } from './UIContext';

interface FavoritesContextType {
    isFavorite: (propertyId: string) => boolean;
    toggleFavorite: (propertyId: string) => Promise<void>;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const { toast } = useUI();
    const navigate = useNavigate();
    const location = useLocation();
    const [ids, setIds] = useState<Set<string>>(new Set());
    const userId = user?.id;

    useEffect(() => {
        if (!userId) {
            setIds(new Set());
            return;
        }
        supabase.from('favorites').select('property_id').eq('user_id', userId)
            .then(({ data }) => setIds(new Set((data ?? []).map(f => f.property_id))));
    }, [userId]);

    const toggleFavorite = useCallback(async (propertyId: string) => {
        if (!userId) {
            toast('Please log in to save properties.', 'info');
            navigate(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`);
            return;
        }
        const saved = ids.has(propertyId);
        const apply = (add: boolean) => setIds(current => {
            const next = new Set(current);
            if (add) next.add(propertyId);
            else next.delete(propertyId);
            return next;
        });
        apply(!saved);
        const { error } = saved
            ? await supabase.from('favorites').delete().eq('user_id', userId).eq('property_id', propertyId)
            : await supabase.from('favorites').insert({ user_id: userId, property_id: propertyId });
        if (error) {
            apply(saved);
            toast(`Could not update saved properties: ${error.message}`, 'error');
        } else {
            toast(saved ? 'Removed from saved properties.' : 'Property saved.');
        }
    }, [userId, ids, toast, navigate, location]);

    return (
        <FavoritesContext.Provider value={{ isFavorite: id => ids.has(id), toggleFavorite }}>
            {children}
        </FavoritesContext.Provider>
    );
}

export const useFavorites = () => {
    const context = useContext(FavoritesContext);
    if (!context) throw new Error('useFavorites must be used within a FavoritesProvider');
    return context;
};
