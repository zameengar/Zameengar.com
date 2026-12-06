import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Rss } from 'lucide-react';
import { NewsletterForm } from '../SiteExtras';
import { supabase } from '../../lib/supabase';
import { Logo } from './Logo';

const COLUMNS = [
    {
        title: 'Explore',
        links: [['Properties for Sale', '/properties?purpose=Sale'], ['Properties for Rent', '/properties?purpose=Rent'], ['Plots', '/properties?type=Plot'], ['Commercial', '/properties?type=Commercial'], ['New Projects', '/projects'], ['Area Guides', '/area-guides'], ['Agents & Agencies', '/agents']],
    },
    {
        title: 'Tools',
        links: [['Home Loan Calculator', '/tools?tool=loan'], ['Area Unit Converter', '/tools?tool=area'], ['Construction Cost', '/tools?tool=construction'], ['Price Index', '/price-index'], ['Compare Properties', '/compare'], ['Blog', '/blog']],
    },
    {
        title: 'Company',
        links: [['About Us', '/about'], ['Contact Us', '/contact'], ['FAQs', '/faq'], ['Terms & Conditions', '/terms'], ['Privacy Policy', '/privacy']],
    },
];

export const Footer = () => {
    const [pages, setPages] = useState<{ slug: string; title: string }[]>([]);
    useEffect(() => {
        supabase.from('pages').select('slug, title').eq('is_published', true).eq('show_in_footer', true).order('title')
            .then(({ data }) => setPages(data ?? []));
    }, []);
    return (
    <footer className="mt-auto bg-brand-950 text-brand-100/70">
        <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
            <div>
                <Logo light />
                <p className="mt-4 max-w-xs text-sm leading-relaxed">
                    Pakistan's trusted real estate marketplace. Find your dream property or list yours for free.
                </p>
                <Link to="/contact" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-brand-300">
                    <Mail className="h-4 w-4" /> Contact support
                </Link>
            </div>
            {COLUMNS.map(col => (
                <div key={col.title}>
                    <h4 className="mb-4 text-xs font-bold uppercase tracking-widest text-white">{col.title}</h4>
                    <ul className="space-y-2.5 text-sm">
                        {col.links.map(([label, to]) => (
                            <li key={to}><Link to={to} className="transition hover:text-brand-300">{label}</Link></li>
                        ))}
                    </ul>
                </div>
            ))}
        </div>
        <div className="container-x flex flex-col gap-4 border-t border-white/10 py-6 md:flex-row md:items-center md:justify-between">
            <div>
                <div className="font-bold text-white">Get property updates by email</div>
                <div className="text-xs">New listings and market news.</div>
            </div>
            <NewsletterForm />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-white/10 px-4 py-5 text-center text-xs">
            <span>&copy; {new Date().getFullYear()} Zameengar. All rights reserved.</span>
            {pages.map(p => <Link key={p.slug} to={`/pages/${p.slug}`} className="hover:text-brand-300">{p.title}</Link>)}
            <a href="/rss.xml" className="flex items-center gap-1 hover:text-brand-300"><Rss className="h-3.5 w-3.5" /> RSS</a>
        </div>
    </footer>
    );
};
