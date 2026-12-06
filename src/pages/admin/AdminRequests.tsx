import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, Trash2 } from 'lucide-react';
import { EmptyState, PageHeader, Spinner, StatusBadge } from '../../components/ui/bits';
import { Stars } from '../../components/Reviews';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../lib/format';
import { DB_UPDATE_HINT } from '../../lib/features';

type Kind = 'claims' | 'reviews';

const QUERIES: Record<Kind, [table: string, select: string]> = {
    claims: ['listing_claims', '*, property:properties(title), user:profiles!listing_claims_user_id_fkey(full_name, email, phone)'],
    reviews: ['reviews', '*, user:profiles!reviews_author_id_fkey(full_name, email), about:profiles!reviews_profile_id_fkey(id, full_name)'],
};
const TITLES: Record<Kind, [string, string]> = {
    claims: ['Listing claims', 'Approving moves the listing to the claimant. Verify ownership documents first.'],
    reviews: ['Reviews', 'Remove reviews that break your rules.'],
};

interface Item {
    id: string;
    status?: string;
    created_at: string;
    property_id?: string;
    property?: { title: string } | null;
    user?: { full_name: string | null; email: string | null; phone?: string | null } | null;
    about?: { id: string; full_name: string | null } | null;
    message?: string;
    comment?: string;
    rating?: number;
}

export default function AdminRequests({ kind }: { kind: Kind }) {
    const { toast, confirm } = useUI();
    const [items, setItems] = useState<Item[] | null>(null);
    const [missing, setMissing] = useState(false);

    const load = useCallback(async () => {
        const [table, select] = QUERIES[kind];
        const { data, error } = await supabase.from(table).select(select).order('created_at', { ascending: false });
        setMissing(!!error);
        setItems((data ?? []) as unknown as Item[]);
    }, [kind]);

    useEffect(() => { setItems(null); load(); }, [load]);

    const decide = async (item: Item, approve: boolean) => {
        if (!(await confirm({ title: `${approve ? 'Approve' : 'Reject'} this claim?`, danger: !approve, confirmLabel: approve ? 'Approve' : 'Reject' }))) return;
        const { error } = await supabase.rpc('review_claim', { claim_id: item.id, approve });
        if (error) return toast(error.message, 'error');
        toast(approve ? 'Approved.' : 'Rejected.');
        load();
    };

    const remove = async (item: Item) => {
        if (!(await confirm({ title: 'Delete review?', danger: true, confirmLabel: 'Delete' }))) return;
        const { error } = await supabase.from('reviews').delete().eq('id', item.id);
        if (error) return toast(error.message, 'error');
        load();
    };

    return (
        <>
            <PageHeader title={TITLES[kind][0]} text={TITLES[kind][1]} />
            {!items ? <Spinner /> : missing ? <EmptyState icon={Database} title="Database update needed" text={DB_UPDATE_HINT} /> : (
                <>
                    {!items.length ? <EmptyState title="Nothing to review" /> : (
                        <div className="space-y-3">
                            {items.map(i => (
                                <article key={i.id} className="card p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            {i.property_id && <Link to={`/properties/${i.property_id}`} className="font-bold text-ink hover:text-brand-700">{i.property?.title || 'Listing'}</Link>}
                                            {i.about && <Link to={`/users/${i.about.id}#reviews`} className="font-bold text-ink hover:text-brand-700">About {i.about.full_name || 'member'}</Link>}
                                            <div className="text-xs text-slate-500">{i.user?.full_name} · {i.user?.email} {i.user?.phone ? `· ${i.user.phone}` : ''} · {formatDate(i.created_at)}</div>
                                        </div>
                                        {i.status && <StatusBadge status={i.status} />}
                                    </div>
                                    {i.rating !== undefined && <div className="mt-2"><Stars value={i.rating} /></div>}
                                    {(i.message || i.comment) && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{i.message || i.comment}</p>}
                                    <div className="mt-3 flex gap-2">
                                        {i.status === 'pending' && (
                                            <>
                                                <button onClick={() => decide(i, true)} className="btn-primary btn-sm">Approve</button>
                                                <button onClick={() => decide(i, false)} className="btn-outline btn-sm !text-red-600">Reject</button>
                                            </>
                                        )}
                                        {kind === 'reviews' && <button onClick={() => remove(i)} className="btn-outline btn-sm !text-red-600"><Trash2 className="h-4 w-4" /> Delete</button>}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </>
            )}
        </>
    );
}
