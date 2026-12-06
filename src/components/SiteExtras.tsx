import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Moon, Sun, Send, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/features';
import { useUI } from '../contexts/UIContext';

export function ThemeToggle({ className = '', label = false }: { className?: string; label?: boolean }) {
    const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
    const toggle = () => {
        const next = !dark;
        document.documentElement.classList.toggle('dark', next);
        try { localStorage.setItem('zg:theme', next ? 'dark' : 'light'); } catch { /* private mode */ }
        setDark(next);
    };
    return (
        <button onClick={toggle} className={`btn-ghost !px-2.5 ${className}`} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
            {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            {label && <span>{dark ? 'Light mode' : 'Dark mode'}</span>}
        </button>
    );
}

/** Message set by the admin under Settings. */
export function AnnouncementBar() {
    const text = useSettings().announcement_text?.trim();
    const [hidden, setHidden] = useState(() => sessionStorage.getItem('zg:promo') === 'x');
    if (hidden || !text) return null;
    return (
        <div className="no-print flex items-center gap-3 bg-accent-400 px-4 py-2 text-sm font-semibold text-ink">
            <span className="flex-1 text-center">{text}</span>
            <button onClick={() => { sessionStorage.setItem('zg:promo', 'x'); setHidden(true); }} aria-label="Close announcement"><X className="h-4 w-4" /></button>
        </div>
    );
}

export function CookieConsent() {
    const [choice, setChoice] = useState(() => localStorage.getItem('zg:consent'));
    if (choice) return null;
    const choose = (value: 'accepted' | 'declined') => {
        localStorage.setItem('zg:consent', value);
        // Google Analytics honours this flag immediately; index.html applies it on later visits
        if (value === 'declined') (window as unknown as Record<string, boolean>)['ga-disable-G-7SS64L9GRC'] = true;
        setChoice(value);
    };
    return (
        <div role="dialog" aria-label="Cookie notice" className="no-print fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-2xl flex-col gap-3 rounded-2xl bg-ink p-4 text-sm text-white shadow-lift sm:flex-row sm:items-center">
            <p className="flex-1 text-white/80">
                We use cookies to keep you signed in and to measure traffic. <Link to="/privacy" className="font-semibold text-white underline">Privacy policy</Link>
            </p>
            <div className="flex gap-2">
                <button onClick={() => choose('declined')} className="btn-sm btn flex-1 border border-white/25 text-white">Decline analytics</button>
                <button onClick={() => choose('accepted')} className="btn-accent btn-sm flex-1">Accept</button>
            </div>
        </div>
    );
}

export function NewsletterForm() {
    const { toast } = useUI();
    const [email, setEmail] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        const { error } = await supabase.from('subscribers').insert({ email: email.trim().toLowerCase() });
        setBusy(false);
        if (error?.code === '23505') return toast('You are already subscribed.', 'info');
        if (error) return toast('Could not subscribe right now. Please try again later.', 'error');
        setEmail('');
        toast('Subscribed. Thank you!');
    };

    return (
        <form onSubmit={submit} className="flex w-full max-w-sm gap-2">
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Your email" aria-label="Email for newsletter"
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-base text-white outline-none placeholder:text-white/40 focus:border-brand-400 sm:text-sm" />
            <button disabled={busy} className="btn-accent" aria-label="Subscribe"><Send className="h-4 w-4" /></button>
        </form>
    );
}
