import { isStaff } from '../../lib/roles';
import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, Building2, PlusCircle, Heart, MessageSquare, UserRound, Bookmark, ShieldAlert, BarChart3 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { PanelShell } from './PanelShell';
import { Spinner } from '../ui/bits';

export const DashboardLayout = () => {
    const { session, profile, isLoading } = useAuth();
    const location = useLocation();
    const [unread, setUnread] = useState(0);
    const userId = session?.user.id;

    useEffect(() => {
        if (!userId) return;
        const count = () => supabase.from('inquiries').select('id', { count: 'exact', head: true });
        // New inquiries to me, plus replies to inquiries I sent
        Promise.all([count().eq('receiver_id', userId).eq('status', 'new'), count().eq('sender_id', userId).eq('sender_unread', true)])
            .then(([received, replies]) => setUnread((received.count ?? 0) + (replies.count ?? 0)));
    }, [userId, location.pathname]);

    if (isLoading) return <Spinner label="Loading dashboard…" />;
    if (!session) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
    if (isStaff(profile)) return <Navigate to={location.pathname === '/dashboard/add-property' ? '/admin/add-property' : '/admin'} replace />;

    return (
        <PanelShell
            subtitle={profile?.account_type === 'agency' ? 'Agency account' : profile?.account_type === 'dealer' ? 'Dealer account' : 'Member'}
            links={[
                { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
                { label: 'My Properties', to: '/dashboard/properties', icon: Building2 },
                { label: 'Add Property', to: '/dashboard/add-property', icon: PlusCircle },
                { label: 'Saved Properties', to: '/dashboard/favorites', icon: Heart },
                { label: 'Saved Searches', to: '/dashboard/searches', icon: Bookmark },
                { label: 'Inquiries', to: '/dashboard/inquiries', icon: MessageSquare, badge: unread },
                { label: 'Analytics', to: '/dashboard/analytics', icon: BarChart3 },
                { label: 'My Profile', to: '/dashboard/profile', icon: UserRound },
            ]}
            banner={profile?.status === 'suspended' && (
                <div className="mb-6 flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                    <ShieldAlert className="h-5 w-5 shrink-0" />
                    Your account is suspended. You cannot post listings or send inquiries. Please contact support.
                </div>
            )}
        />
    );
};
