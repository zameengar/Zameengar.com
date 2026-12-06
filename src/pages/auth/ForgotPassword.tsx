import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Alert, AuthShell, isGmail } from '../../components/AuthShell';
import { supabase } from '../../lib/supabase';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        if (!isGmail(email)) return setError('Only @gmail.com accounts are permitted.');
        setLoading(true);
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
            redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) setError(error.message);
        else setSuccess('Reset instructions have been sent. Check your inbox and spam folder.');
        setLoading(false);
    };

    return (
        <AuthShell title="Forgot password?" subtitle="We will email you a link to set a new one">
            <Alert error={error} success={success} />
            <form onSubmit={submit} className="space-y-4">
                <label className="block"><span className="label">Email address</span>
                    <input className="input" type="email" required placeholder="you@gmail.com" value={email} onChange={e => setEmail(e.target.value)} />
                </label>
                <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Sending…' : 'Send reset link'}</button>
            </form>
            <p className="mt-5 border-t border-slate-100 pt-4 text-center">
                <Link to="/login" className="inline-flex items-center gap-2 text-sm font-bold text-brand-700"><ArrowLeft className="h-4 w-4" /> Back to login</Link>
            </p>
        </AuthShell>
    );
}
