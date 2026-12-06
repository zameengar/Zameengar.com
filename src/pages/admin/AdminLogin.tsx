import { isStaff } from '../../lib/roles';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Alert, AuthShell, PasswordInput } from '../../components/AuthShell';
import { Spinner } from '../../components/ui/bits';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';

export default function AdminLogin() {
    const { session, profile, isLoading, signOut } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setError(error.message);
        setLoading(false);
    };

    if (isLoading) return <Spinner />;
    if (isStaff(profile)) return <Navigate to="/admin" replace />;

    return (
        <div className="min-h-screen bg-brand-950 pt-10">
            <AuthShell title="Admin login" subtitle="Zameengar administration">
                {session ? (
                    <div className="space-y-3 text-center">
                        <Alert error="This account does not have administrator access." />
                        <button onClick={signOut} className="btn-dark w-full">Sign out</button>
                        <Link to="/" className="block text-sm font-bold text-brand-700">Back to website</Link>
                    </div>
                ) : (
                    <form onSubmit={submit} className="space-y-4">
                        <Alert error={error} />
                        <label className="block"><span className="label">Admin email</span>
                            <input className="input" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
                        </label>
                        <PasswordInput label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
                        <button type="submit" disabled={loading} className="btn-dark w-full">{loading ? 'Authenticating…' : 'Log in'}</button>
                    </form>
                )}
            </AuthShell>
        </div>
    );
}
