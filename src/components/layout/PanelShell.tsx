import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X, LogOut, ExternalLink } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Logo } from './Logo';
import { Avatar, Spinner } from '../ui/bits';
import { ThemeToggle } from '../SiteExtras';

export interface PanelLink {
    label: string;
    to: string;
    icon: LucideIcon;
    end?: boolean;
    badge?: number;
}

/** Shared sidebar shell for the user dashboard and the admin panel. */
export function PanelShell({ links, subtitle, banner }: { links: PanelLink[]; subtitle: string; banner?: React.ReactNode }) {
    const { profile, signOut } = useAuth();
    const [open, setOpen] = useState(false);
    const { pathname } = useLocation();

    useEffect(() => setOpen(false), [pathname]);

    const nav = (
        <>
            <nav className="flex-1 space-y-1">
                {links.map(({ label, to, icon: Icon, end, badge }) => (
                    <NavLink key={to} to={to} end={end}
                        className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-brand-600 text-white' : 'text-brand-100/70 hover:bg-white/10 hover:text-white'}`}>
                        <Icon className="h-5 w-5" />
                        <span className="flex-1">{label}</span>
                        {!!badge && <span className="rounded-full bg-accent-400 px-2 py-0.5 text-[10px] font-bold text-ink">{badge}</span>}
                    </NavLink>
                ))}
            </nav>
            <div className="mt-4 space-y-1 border-t border-white/10 pt-4">
                <Link to="/" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-brand-100/70 hover:bg-white/10 hover:text-white">
                    <ExternalLink className="h-5 w-5" /> View website
                </Link>
                <ThemeToggle label className="w-full !justify-start !px-3 !text-brand-100/70 hover:!bg-white/10" />
                <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-300 hover:bg-white/10">
                    <LogOut className="h-5 w-5" /> Log out
                </button>
            </div>
        </>
    );

    return (
        <div className="min-h-screen md:flex">
            <div className="sticky top-0 z-40 flex items-center justify-between bg-brand-950 px-4 py-3 md:hidden">
                <Logo light />
                <button onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open} className="text-white">
                    {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                </button>
            </div>
            {open && <div className="sticky top-[60px] z-30 flex flex-col bg-brand-950 p-4 md:hidden">{nav}</div>}

            <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto bg-brand-950 p-4 md:flex">
                <div className="px-2"><Logo light /></div>
                <div className="my-5 flex items-center gap-3 rounded-2xl bg-white/5 p-3">
                    <Avatar name={profile?.full_name} url={profile?.avatar_url} className="h-10 w-10" />
                    <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-white">{profile?.full_name || 'My account'}</div>
                        <div className="text-xs text-brand-100/50">{subtitle}</div>
                    </div>
                </div>
                {nav}
            </aside>

            <div className="min-w-0 flex-1 p-4 sm:p-8">
                <div className="mx-auto max-w-6xl">
                    {banner}
                    <Suspense fallback={<Spinner />}><Outlet /></Suspense>
                </div>
            </div>
        </div>
    );
}
