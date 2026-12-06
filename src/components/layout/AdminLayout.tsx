import { Navigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, Building2, Clock, Users, MapPin, Flag, Settings, Mail, Building, BarChart3, Hand, Star, FileText, ListPlus, AtSign, PlusCircle, History } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PanelShell } from './PanelShell';
import { Spinner } from '../ui/bits';
import { can, isStaff, roleLabel, type Section } from '../../lib/roles';

/** `need` empty means any staff member. */
const LINKS: { label: string; to: string; icon: typeof Users; need?: Section; end?: boolean }[] = [
    { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, need: 'listings', end: true },
    { label: 'Add Property', to: '/admin/add-property', icon: PlusCircle },
    { label: 'All Properties', to: '/admin/properties', icon: Building2, need: 'listings', end: true },
    { label: 'Pending Approval', to: '/admin/properties/pending', icon: Clock, need: 'listings' },
    { label: 'Users & Roles', to: '/admin/users', icon: Users, need: 'admin' },
    { label: 'Locations', to: '/admin/locations', icon: MapPin, need: 'content' },
    { label: 'Projects', to: '/admin/projects', icon: Building, need: 'content' },
    { label: 'Reports', to: '/admin/reports', icon: Flag, need: 'moderation' },
    { label: 'Messages', to: '/admin/messages', icon: Mail, need: 'moderation' },
    { label: 'Reviews', to: '/admin/reviews', icon: Star, need: 'moderation' },
    { label: 'Claims', to: '/admin/claims', icon: Hand, need: 'moderation' },
    { label: 'Analytics', to: '/admin/analytics', icon: BarChart3, need: 'admin' },
    { label: 'Subscribers', to: '/admin/subscribers', icon: AtSign, need: 'content' },
    { label: 'Pages', to: '/admin/pages', icon: FileText, need: 'content' },
    { label: 'Custom Fields', to: '/admin/fields', icon: ListPlus, need: 'content' },
    { label: 'Activity Log', to: '/admin/activity', icon: History, need: 'admin' },
    { label: 'Settings', to: '/admin/settings', icon: Settings, need: 'admin' },
];

export const AdminLayout = () => {
    const { session, profile, isLoading } = useAuth();
    const { pathname } = useLocation();

    if (isLoading) return <Spinner label="Loading admin panel…" />;
    if (!session) return <Navigate to="/admin/login" replace />;
    if (!isStaff(profile)) return <Navigate to="/dashboard" replace />;

    const links = LINKS.filter(l => !l.need || can(profile, l.need));
    // Typing an address you have no rights for sends you to your first allowed page
    const current = pathname.startsWith('/admin/properties/edit/')
        ? { need: 'listings' as Section }
        : LINKS.find(l => l.to === pathname);
    if (current?.need && !can(profile, current.need)) {
        return <Navigate to={links.find(l => l.need)?.to ?? '/admin/add-property'} replace />;
    }

    return <PanelShell subtitle={roleLabel(profile?.role)} links={links} />;
};
