import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, AuthShell, GoogleButton, PasswordInput, isGmail } from '../../components/AuthShell';
import { safeRedirect } from '../../components/layout/PublicLayout';
import { supabase } from '../../lib/supabase';
import SEO from '../../components/SEO';

export default function Register() {
    const [params] = useSearchParams();
    const [fullName, setFullName] = useState('');
    const [accountType, setAccountType] = useState('user');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const redirect = safeRedirect(params.get('redirect'));
    const query = redirect ? `?redirect=${encodeURIComponent(redirect)}` : '';

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        if (fullName.trim().length < 3) return setError('Full name must be at least 3 characters long.');
        if (!isGmail(email)) return setError('Registration is restricted to @gmail.com email addresses.');
        setLoading(true);
        const { data, error } = await supabase.auth.signUp({
            email: email.trim().toLowerCase(),
            password,
            options: { data: { full_name: fullName.trim(), account_type: accountType } },
        });
        if (error) setError(error.message);
        // With a session the guest-only layout redirects by itself
        else if (!data.session) setSuccess('Almost done: open the confirmation link we emailed you, then log in.');
        setLoading(false);
    };

    return (
        <AuthShell title="Create your account" subtitle="Save properties, send inquiries and list your own">
            <SEO title="Register" description="Create a free Zameengar account." url="https://zameengar.com/register" />
            <Alert error={error} success={success} />
            <GoogleButton label="Sign up with Google" redirect={redirect ?? '/dashboard'} onError={setError} />
            <form onSubmit={submit} className="space-y-4">
                <label className="block"><span className="label">Full name</span>
                    <input className="input" required autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} />
                </label>
                <label className="block"><span className="label">I am registering as</span>
                    <select className="input" value={accountType} onChange={e => setAccountType(e.target.value)}>
                        <option value="user">Individual / buyer / property owner</option>
                        <option value="dealer">Real estate dealer</option>
                        <option value="agency">Real estate agency</option>
                    </select>
                </label>
                <label className="block"><span className="label">Email</span>
                    <input className="input" type="email" required autoComplete="email" placeholder="you@gmail.com" value={email} onChange={e => setEmail(e.target.value)} />
                </label>
                <PasswordInput label="Password (at least 6 characters)" autoComplete="new-password" value={password} onChange={setPassword} />
                <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Creating account…' : 'Create account'}</button>
                <p className="text-center text-xs text-slate-400">
                    By registering you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.
                </p>
            </form>
            <p className="mt-5 border-t border-slate-100 pt-4 text-center text-sm">
                Already registered? <Link to={`/login${query}`} className="font-bold text-brand-700 hover:underline">Log in</Link>
            </p>
        </AuthShell>
    );
}
