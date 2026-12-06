import { isStaff } from '../../lib/roles';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Heart, GitCompareArrows, Plus, LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCompare } from '../PropertyCard';
import { Logo } from './Logo';
import { Avatar } from '../ui/bits';
import { ThemeToggle } from '../SiteExtras';

const NAV = [
    { label: 'Buy', to: '/properties?purpose=Sale' },
    { label: 'Rent', to: '/properties?purpose=Rent' },
    { label: 'Plots', to: '/properties?type=Plot' },
    { label: 'New Projects', to: '/projects' },
    { label: 'Area Guides', to: '/area-guides' },
    { label: 'Price Index', to: '/price-index' },
    { label: 'Agents', to: '/agents' },
    { label: 'Tools', to: '/tools' },
    { label: 'Blog', to: '/blog' },
];

export const Header = () => {
    const { session, profile, signOut } = useAuth();
    const { ids } = useCompare();
    const [open, setOpen] = useState(false);
    const { pathname, search } = useLocation();
    const dashboardPath = isStaff(profile) ? '/admin' : '/dashboard';

    useEffect(() => setOpen(false), [pathname, search]);

    const isActive = (to: string) => (to.includes('?') ? pathname + search === to : pathname.startsWith(to));

    return (
        <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/90 backdrop-blur-lg">
            <div className="container-x flex h-16 items-center justify-between gap-4">
                <Logo />

                <div className="flex items-center gap-1.5">
                    {ids.length > 0 && (
                        <Link to="/compare" className="btn-ghost relative !px-2.5" aria-label={`Compare ${ids.length} properties`}>
                            <GitCompareArrows className="h-5 w-5" />
                            <span className="absolute -right-0.5 -top-0.5 grid h-4 w-4 place-items-center rounded-full bg-accent-400 text-[10px] font-bold text-ink">{ids.length}</span>
                        </Link>
                    )}
                    <ThemeToggle />
                    {!isStaff(profile) && (
                        <Link to={session ? '/dashboard/favorites' : '/login?redirect=/dashboard/favorites'} className="btn-ghost hidden !px-2.5 sm:inline-flex" aria-label="Saved properties">
                            <Heart className="h-5 w-5" />
                        </Link>
                    )}
                    {session ? (
                        <>
                            <Link to={dashboardPath} className="btn-ghost hidden !px-2 lg:inline-flex" title="Dashboard">
                                <Avatar name={profile?.full_name} url={profile?.avatar_url} className="h-8 w-8 text-sm" />
                                <span className="max-w-[8rem] truncate">{profile?.full_name?.split(' ')[0] || 'Account'}</span>
                            </Link>
                            <button onClick={signOut} className="btn-ghost hidden !px-2.5 lg:inline-flex" aria-label="Log out" title="Log out">
                                <LogOut className="h-5 w-5" />
                            </button>
                        </>
                    ) : (
                        <Link to="/login" className="btn-ghost hidden lg:inline-flex">Log in</Link>
                    )}
                    <Link to="/dashboard/add-property" className="btn-primary hidden sm:inline-flex">
                        <Plus className="h-4 w-4" /> Post Property
                    </Link>
                    <button onClick={() => setOpen(!open)} className="btn-ghost !px-2.5 lg:hidden" aria-label="Menu" aria-expanded={open}>
                        {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                    </button>
                </div>
            </div>

            {/* Second row of navigation, as on large property portals */}
            <nav className="hidden bg-brand-950 lg:block" aria-label="Main">
                <div className="container-x flex items-center gap-1 py-1.5">
                    {NAV.map(item => (
                        <Link key={item.label} to={item.to}
                            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${isActive(item.to) ? 'bg-white text-brand-900' : 'text-brand-100/80 hover:bg-white/10 hover:text-white'}`}>
                            {item.label}
                        </Link>
                    ))}
                </div>
            </nav>

            {open && (
                <nav className="absolute inset-x-0 max-h-[80vh] overflow-y-auto border-b border-slate-200 bg-white p-4 shadow-lift lg:hidden">
                    <div className="grid grid-cols-2 gap-2">
                        {NAV.map(item => <Link key={item.label} to={item.to} className="btn-outline">{item.label}</Link>)}
                    </div>
                    <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3">
                        <Link to="/dashboard/add-property" className="btn-primary"><Plus className="h-4 w-4" /> Post Property</Link>
                        {session ? (
                            <>
                                <Link to={dashboardPath} className="btn-outline"><LayoutDashboard className="h-4 w-4" /> Dashboard</Link>
                                <button onClick={signOut} className="btn-ghost text-red-600"><LogOut className="h-4 w-4" /> Log out</button>
                            </>
                        ) : (
                            <div className="grid grid-cols-2 gap-2">
                                <Link to="/login" className="btn-outline">Log in</Link>
                                <Link to="/register" className="btn-dark">Sign up</Link>
                            </div>
                        )}
                    </div>
                </nav>
            )}
        </header>
    );
};
