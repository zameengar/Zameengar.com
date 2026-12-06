import { Suspense, useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { GitCompareArrows } from 'lucide-react';
import { Header } from './Header';
import { Footer } from './Footer';
import { Spinner } from '../ui/bits';
import { useCompare } from '../PropertyCard';
import { AnnouncementBar, CookieConsent } from '../SiteExtras';

function CompareBar() {
    const { ids, clear } = useCompare();
    const { pathname } = useLocation();
    // Hidden on a listing page on small screens, where the contact bar sits
    const onListing = pathname.startsWith('/properties/');
    if (!ids.length || pathname === '/compare') return null;
    return (
        <div className={`${onListing ? 'hidden lg:flex' : 'flex'} no-print sticky bottom-4 z-40 mx-auto mb-4 w-fit max-w-[calc(100%-2rem)] animate-fade-up items-center gap-3 rounded-2xl bg-ink py-2.5 pl-4 pr-2.5 text-sm text-white shadow-lift`}>
            <GitCompareArrows className="h-4 w-4 shrink-0 text-accent-400" />
            <span className="font-semibold">{ids.length} selected</span>
            <button onClick={clear} className="text-white/60 hover:text-white">Clear</button>
            <Link to="/compare" className="btn-accent btn-sm">Compare now</Link>
        </div>
    );
}

export function SiteLayout() {
    const onListing = useLocation().pathname.startsWith('/properties/');
    return (
        <div className={`flex min-h-screen flex-col ${onListing ? 'pb-[72px] lg:pb-0' : ''}`}>
            <AnnouncementBar />
            <Header />
            <main className="flex-1">
                <Suspense fallback={<Spinner />}><Outlet /></Suspense>
            </main>
            <CompareBar />
            <Footer />
            <CookieConsent />
        </div>
    );
}

export function ScrollToTop() {
    const { pathname } = useLocation();
    useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
    return null;
}
