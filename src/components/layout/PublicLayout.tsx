import { isStaff } from '../../lib/roles';
import { Navigate, Outlet, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Spinner } from '../ui/bits';

/** Only same-site paths are honoured, so a crafted link cannot send people elsewhere after login. */
export const safeRedirect = (value: string | null) => (value && /^\/(?![/\\])/.test(value) ? value : null);

/** Guest-only pages (login, register, forgot password). */
export const PublicLayout = () => {
    const { session, profile, isLoading } = useAuth();
    const [params] = useSearchParams();

    if (isLoading) return <Spinner />;
    if (!session) return <Outlet />;

    if (isStaff(profile)) return <Navigate to="/admin" replace />;
    return <Navigate to={safeRedirect(params.get('redirect')) ?? '/dashboard'} replace />;
};
