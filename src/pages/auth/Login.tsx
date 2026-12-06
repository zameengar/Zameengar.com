import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, AuthShell, GoogleButton, PasswordInput, isGmail } from '../../components/AuthShell';
import { safeRedirect } from '../../components/layout/PublicLayout';
import { supabase } from '../../lib/supabase';
import SEO from '../../components/SEO';

export default function Login() {
    const [params] = useSearchParams();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const redirect = safeRedirect(params.get('redirect'));
    const query = redirect ? `?redirect=${encodeURIComponent(redirect)}` : '';

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!isGmail(email)) return setError('Only @gmail.com accounts are permitted.');
        setLoading(true);
        // The guest-only layout redirects as soon as the session appears
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) {
            setError(error.message);
            setLoading(false);
        }
    };

    return (
        <AuthShell title="Welcome back" subtitle="Log in to your Zameengar account">
            <SEO title="Log in" description="Log in to Zameengar." url="https://zameengar.com/login" noIndex />
            <Alert error={error} />
            <GoogleButton label="Continue with Google" redirect={redirect ?? '/dashboard'} onError={setError} />
            <form onSubmit={submit} className="space-y-4">
                <label className="block"><span className="label">Email</span>
                    <input className="input" type="email" required autoComplete="email" placeholder="you@gmail.com" value={email} onChange={e => setEmail(e.target.value)} />
                </label>
                <PasswordInput label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
                <div className="text-right"><Link to="/forgot-password" className="text-xs font-bold text-brand-700 hover:underline">Forgot password?</Link></div>
                <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Logging in…' : 'Log in'}</button>
            </form>
            <p className="mt-5 border-t border-slate-100 pt-4 text-center text-sm">
                New to Zameengar? <Link to={`/register${query}`} className="font-bold text-brand-700 hover:underline">Create an account</Link>
            </p>
        </AuthShell>
    );
}
