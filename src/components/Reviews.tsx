import { can } from '../lib/roles';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Star, Reply, Trash2 } from 'lucide-react';
import { Avatar } from './ui/bits';
import { useAuth } from '../contexts/AuthContext';
import { useUI } from '../contexts/UIContext';
import { supabase } from '../lib/supabase';
import { timeAgo } from '../lib/format';

interface Review {
    id: string;
    author_id: string;
    rating: number;
    comment: string;
    reply: string | null;
    created_at: string;
    author: { full_name: string | null; avatar_url: string | null } | null;
}

export const Stars = ({ value, className = 'h-4 w-4' }: { value: number; className?: string }) => (
    <span className="inline-flex" aria-label={`${value.toFixed(1)} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map(n => <Star key={n} className={`${className} ${n <= Math.round(value) ? 'fill-accent-400 text-accent-400' : 'text-slate-300'}`} />)}
    </span>
);

const average = (list: { rating: number }[]) => list.reduce((sum, r) => sum + r.rating, 0) / (list.length || 1);

/** Small "★ 4.5 (12)" line for sidebars. */
export function RatingSummary({ profileId }: { profileId: string }) {
    const [rows, setRows] = useState<{ rating: number }[]>([]);
    useEffect(() => {
        supabase.from('reviews').select('rating').eq('profile_id', profileId).then(({ data }) => setRows(data ?? []));
    }, [profileId]);
    return (
        <Link to={`/users/${profileId}#reviews`} className="flex items-center gap-2 text-xs text-slate-500 hover:text-brand-700">
            <Stars value={rows.length ? average(rows) : 0} />
            {rows.length ? `${average(rows).toFixed(1)} (${rows.length} reviews)` : 'No reviews yet'}
        </Link>
    );
}

export function Reviews({ profileId }: { profileId: string }) {
    const { profile } = useAuth();
    const { toast, confirm, prompt } = useUI();
    const { pathname } = useLocation();
    const [reviews, setReviews] = useState<Review[] | null>(null);
    const [available, setAvailable] = useState(true);
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from('reviews')
            .select('*, author:profiles!reviews_author_id_fkey(full_name, avatar_url)')
            .eq('profile_id', profileId).order('created_at', { ascending: false });
        setAvailable(!error);
        setReviews((data ?? []) as Review[]);
    }, [profileId]);

    useEffect(() => { load(); }, [load]);

    const mine = reviews?.find(r => r.author_id === profile?.id);
    useEffect(() => {
        if (mine) { setRating(mine.rating); setComment(mine.comment); }
    }, [mine]);

    if (!available || !reviews) return null;
    const isOwner = profile?.id === profileId;

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (comment.trim().length < 5) return toast('Please write a few words.', 'error');
        setBusy(true);
        const { error } = mine
            ? await supabase.from('reviews').update({ rating, comment: comment.trim() }).eq('id', mine.id)
            : await supabase.from('reviews').insert({ profile_id: profileId, author_id: profile!.id, rating, comment: comment.trim() });
        setBusy(false);
        if (error) return toast(error.message, 'error');
        toast(mine ? 'Review updated.' : 'Review posted.');
        load();
    };

    const reply = async (r: Review) => {
        const text = await prompt({ title: 'Reply to review', input: { label: 'Your reply', defaultValue: r.reply ?? '' }, confirmLabel: 'Post reply' });
        if (text === null) return;
        const { error } = await supabase.from('reviews').update({ reply: text.trim() || null }).eq('id', r.id);
        if (error) return toast(error.message, 'error');
        load();
    };

    const remove = async (r: Review) => {
        if (!(await confirm({ title: 'Delete review?', danger: true, confirmLabel: 'Delete' }))) return;
        const { error } = await supabase.from('reviews').delete().eq('id', r.id);
        if (error) return toast(error.message, 'error');
        setComment('');
        setRating(5);
        load();
    };

    return (
        <section id="reviews" className="mt-10 scroll-mt-32">
            <div className="mb-5 flex flex-wrap items-center gap-3">
                <h2 className="section-title">Reviews</h2>
                {reviews.length > 0 && <><Stars value={average(reviews)} className="h-5 w-5" /><span className="text-sm font-bold">{average(reviews).toFixed(1)} · {reviews.length}</span></>}
            </div>

            {!isOwner && (profile ? (
                <form onSubmit={submit} className="card mb-5 space-y-3 p-5">
                    <div className="flex items-center gap-1" role="radiogroup" aria-label="Your rating">
                        {[1, 2, 3, 4, 5].map(n => (
                            <button type="button" key={n} onClick={() => setRating(n)} role="radio" aria-checked={rating === n} aria-label={`${n} stars`} className="p-1">
                                <Star className={`h-7 w-7 ${n <= rating ? 'fill-accent-400 text-accent-400' : 'text-slate-300'}`} />
                            </button>
                        ))}
                    </div>
                    <textarea className="input" rows={3} maxLength={1000} required value={comment} onChange={e => setComment(e.target.value)} placeholder="How was your experience?" aria-label="Your review" />
                    <button className="btn-primary" disabled={busy}>{mine ? 'Update review' : 'Post review'}</button>
                </form>
            ) : (
                <p className="card mb-5 p-5 text-sm"><Link to={`/login?redirect=${encodeURIComponent(pathname)}`} className="font-bold text-brand-700">Log in</Link> to write a review.</p>
            ))}

            <div className="space-y-3">
                {!reviews.length && <p className="text-sm text-slate-500">No reviews yet.</p>}
                {reviews.map(r => (
                    <article key={r.id} className="card p-5">
                        <div className="flex items-center gap-3">
                            <Avatar name={r.author?.full_name} url={r.author?.avatar_url} className="h-10 w-10" />
                            <div className="flex-1">
                                <div className="text-sm font-bold text-ink">{r.author?.full_name || 'Member'}</div>
                                <div className="flex items-center gap-2 text-xs text-slate-400"><Stars value={r.rating} /> {timeAgo(r.created_at)}</div>
                            </div>
                            {isOwner && <button onClick={() => reply(r)} className="btn-outline btn-sm"><Reply className="h-4 w-4" /> Reply</button>}
                            {(r.author_id === profile?.id || can(profile, 'moderation')) && <button onClick={() => remove(r)} className="btn-ghost btn-sm text-red-600" aria-label="Delete review"><Trash2 className="h-4 w-4" /></button>}
                        </div>
                        <p className="mt-3 whitespace-pre-wrap break-words text-sm">{r.comment}</p>
                        {r.reply && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm"><b>Reply:</b> {r.reply}</p>}
                    </article>
                ))}
            </div>
        </section>
    );
}
