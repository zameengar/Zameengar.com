import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../lib/types';

interface AuthContextType {
    session: Session | null;
    user: User | null;
    profile: Profile | null;
    signOut: () => Promise<void>;
    refreshProfile: () => Promise<void>;
    isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const [session, setSession] = useState<Session | null>(null);
    const [sessionReady, setSessionReady] = useState(false);
    const [profile, setProfile] = useState<Profile | null>(null);
    // The user id the profile was last fetched for. Loading is only true until it matches the session,
    // so a token refresh (e.g. returning to the tab) no longer unmounts pages and wipes half-filled forms.
    const [loadedFor, setLoadedFor] = useState<string | null>(null);

    const userId = session?.user.id ?? null;

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setSession(data.session);
            setSessionReady(true);
        });
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
            setSession(next);
            setSessionReady(true);
        });
        return () => subscription.unsubscribe();
    }, []);

    const fetchProfile = useCallback(async (id: string) => {
        const { data } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
        setProfile(data as Profile | null);
        setLoadedFor(id);
    }, []);

    useEffect(() => {
        if (userId) fetchProfile(userId);
        else {
            setProfile(null);
            setLoadedFor(null);
        }
    }, [userId, fetchProfile]);

    const refreshProfile = useCallback(async () => {
        if (userId) await fetchProfile(userId);
    }, [userId, fetchProfile]);

    const signOut = useCallback(async () => {
        await supabase.auth.signOut();
    }, []);

    const isLoading = !sessionReady || (userId !== null && loadedFor !== userId);

    return (
        <AuthContext.Provider value={{ session, user: session?.user ?? null, profile, signOut, refreshProfile, isLoading }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within an AuthProvider');
    return context;
};
