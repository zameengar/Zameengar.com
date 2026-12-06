import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, AuthShell, PasswordInput } from '../../components/AuthShell';
import { Spinner } from '../../components/ui/bits';
import { useAuth } from '../../contexts/AuthContext';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';

export default function ResetPassword() {
    // The recovery link signs the visitor in, so a session means the link was valid
    const { session, isLoading } = useAuth();
    const { toast } = useUI();
    const navigate = useNavigate();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (password !== confirm) return setError('Passwords do not match.');
        setLoading(true);
        const { error } = await supabase.auth.updateUser({ password });
        setLoading(false);
        if (error) return setError(error.message);
        toast('Password updated.');
        navigate('/dashboard');
    };

    if (isLoading) return <Spinner label="Verifying your link…" />;

    if (!session) {
        return (
            <AuthShell title="Invalid or expired link" subtitle="Request a new password reset link.">
                <Link to="/forgot-password" className="btn-primary w-full">Request new link</Link>
            </AuthShell>
        );
    }

    return (
        <AuthShell title="Set a new password" subtitle="Choose a strong password for your account">
            <Alert error={error} />
            <form onSubmit={submit} className="space-y-4">
                <PasswordInput label="New password" autoComplete="new-password" value={password} onChange={setPassword} />
                <PasswordInput label="Confirm new password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
                <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Updating…' : 'Update password'}</button>
            </form>
        </AuthShell>
    );
}
