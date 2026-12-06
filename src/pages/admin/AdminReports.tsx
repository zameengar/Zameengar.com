import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { PageHeader, Spinner, StatusBadge, EmptyState } from '../../components/ui/bits';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../lib/format';

interface Report {
    id: string;
    reason: string;
    description: string | null;
    status: string;
    created_at: string;
    property: { id: string; title: string; status: string } | null;
    reporter: { full_name: string | null; email: string | null } | null;
}

export default function AdminReports() {
    const { toast, confirm } = useUI();
    const [reports, setReports] = useState<Report[] | null>(null);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from('property_reports')
            .select('*, property:properties(id, title, status), reporter:profiles!property_reports_reported_by_fkey(full_name, email)')
            .order('created_at', { ascending: false });
        if (error) toast(error.message, 'error');
        setReports((data ?? []) as Report[]);
    }, [toast]);

    useEffect(() => { load(); }, [load]);

    const resolve = async (report: Report) => {
        const { error } = await supabase.from('property_reports').update({ status: 'resolved', resolved_at: new Date().toISOString() }).eq('id', report.id);
        if (error) return toast(error.message, 'error');
        toast('Report resolved.');
        load();
    };

    const takeDown = async (report: Report) => {
        if (!report.property || !(await confirm({ title: 'Take down this listing?', message: report.property.title, danger: true, confirmLabel: 'Take down' }))) return;
        const { error } = await supabase.from('properties').update({ status: 'rejected', rejection_reason: `Reported: ${report.reason}` }).eq('id', report.property.id);
        if (error) return toast(error.message, 'error');
        resolve(report);
    };

    return (
        <>
            <PageHeader title="Reports" />
            {!reports ? <Spinner /> : !reports.length ? <EmptyState icon={Flag} title="No reports" /> : (
                <div className="space-y-3">
                    {reports.map(r => (
                        <article key={r.id} className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2"><StatusBadge status={r.status} /><b className="text-ink">{r.reason}</b></div>
                                {r.property
                                    ? <Link to={`/properties/${r.property.id}`} className="mt-1 block truncate text-sm font-semibold text-brand-700 hover:underline">{r.property.title}</Link>
                                    : <p className="mt-1 text-sm text-slate-400">Listing removed</p>}
                                {r.description && <p className="mt-1 break-words text-sm">{r.description}</p>}
                                <p className="mt-1 text-xs text-slate-400">By {r.reporter?.full_name || 'Unknown'} ({r.reporter?.email ?? '—'}) · {formatDate(r.created_at)}</p>
                            </div>
                            {r.status !== 'resolved' && (
                                <div className="flex gap-2">
                                    {r.property?.status === 'approved' && <button onClick={() => takeDown(r)} className="btn-outline btn-sm !text-red-600">Take down listing</button>}
                                    <button onClick={() => resolve(r)} className="btn-primary btn-sm">Mark resolved</button>
                                </div>
                            )}
                        </article>
                    ))}
                </div>
            )}
        </>
    );
}
