import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { EmptyState, PageHeader, Spinner } from '../../components/ui/bits';
import { supabase } from '../../lib/supabase';

interface Log { id: string; action: string; entity_type: string; description: string | null; created_at: string; admin: { full_name: string | null } | null }

export default function AdminActivity() {
    const [logs, setLogs] = useState<Log[] | null>(null);

    useEffect(() => {
        supabase.from('admin_logs').select('*, admin:profiles!admin_logs_admin_id_fkey(full_name)')
            .order('created_at', { ascending: false }).limit(200)
            .then(({ data }) => setLogs((data ?? []) as Log[]));
    }, []);

    return (
        <>
            <PageHeader title="Activity log" text="The last 200 changes made by staff to listings and users." />
            {!logs ? <Spinner /> : !logs.length ? <EmptyState icon={History} title="No activity recorded yet" /> : (
                <div className="card divide-y divide-slate-100">
                    {logs.map(l => (
                        <div key={l.id} className="px-4 py-3 text-sm">
                            <div><b className="text-ink">{l.admin?.full_name || 'Staff'}</b> {l.action === 'delete' ? 'deleted' : 'updated'} a {l.entity_type === 'profiles' ? 'user' : 'listing'}</div>
                            <div className="break-words text-slate-500">{l.description}</div>
                            <div className="text-xs text-slate-400">{new Date(l.created_at).toLocaleString()}</div>
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}
