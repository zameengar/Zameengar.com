import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Phone, Mail, MessageCircle, CheckCheck, Send, Reply } from 'lucide-react';
import { EmptyState, PageHeader, Spinner, StatusBadge } from '../../components/ui/bits';
import { useAuth } from '../../contexts/AuthContext';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { formatDate, whatsappNumber } from '../../lib/format';

interface Inquiry {
    id: string;
    property_id: string;
    name: string;
    email: string;
    phone: string;
    message: string;
    status: string;
    sender_unread?: boolean;
    created_at: string;
    property: { title: string } | null;
}

interface ThreadReply { id: string; sender_id: string; body: string; created_at: string }

function Thread({ inquiry, userId, sent }: { inquiry: Inquiry; userId: string; sent: boolean }) {
    const { toast } = useUI();
    const [open, setOpen] = useState(false);
    const [replies, setReplies] = useState<ThreadReply[]>([]);
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from('inquiry_replies').select('*').eq('inquiry_id', inquiry.id).order('created_at');
        if (error) toast('Replies are not available yet.', 'info');
        setReplies((data ?? []) as ThreadReply[]);
    }, [inquiry.id, toast]);

    const toggle = () => {
        if (!open) {
            load();
            if (sent && inquiry.sender_unread) supabase.rpc('mark_inquiry_seen', { inquiry: inquiry.id }).then(() => {});
        }
        setOpen(!open);
    };

    const send = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!body.trim()) return;
        setBusy(true);
        const { error } = await supabase.from('inquiry_replies').insert({ inquiry_id: inquiry.id, sender_id: userId, body: body.trim() });
        setBusy(false);
        if (error) return toast(error.message, 'error');
        setBody('');
        load();
    };

    return (
        <div className="mt-3">
            <button onClick={toggle} aria-expanded={open} className="btn-ghost btn-sm text-brand-700">
                <Reply className="h-4 w-4" /> {open ? 'Hide conversation' : 'Conversation'}
                {sent && inquiry.sender_unread && !open && <span className="badge bg-accent-400 text-ink">New reply</span>}
            </button>
            {open && (
                <div className="mt-2 space-y-2">
                    {replies.map(r => (
                        <div key={r.id} className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${r.sender_id === userId ? 'ml-auto bg-brand-700 text-white' : 'bg-slate-100'}`}>
                            <p className="whitespace-pre-wrap break-words">{r.body}</p>
                            <span className="text-[10px] opacity-60">{formatDate(r.created_at)}</span>
                        </div>
                    ))}
                    <form onSubmit={send} className="flex gap-2">
                        <input className="input" placeholder="Write a reply" aria-label="Write a reply" maxLength={2000} value={body} onChange={e => setBody(e.target.value)} />
                        <button className="btn-primary" disabled={busy} aria-label="Send reply"><Send className="h-4 w-4" /></button>
                    </form>
                </div>
            )}
        </div>
    );
}

export default function UserInquiries() {
    const { profile } = useAuth();
    const { toast } = useUI();
    const [tab, setTab] = useState<'received' | 'sent'>('received');
    const [items, setItems] = useState<Inquiry[] | null>(null);
    const userId = profile?.id;

    const load = useCallback(async () => {
        if (!userId) return;
        const { data, error } = await supabase.from('inquiries')
            .select('*, property:properties(title)')
            .eq(tab === 'received' ? 'receiver_id' : 'sender_id', userId)
            .order('created_at', { ascending: false });
        if (error) toast(error.message, 'error');
        setItems((data ?? []) as Inquiry[]);
    }, [userId, tab, toast]);

    useEffect(() => {
        setItems(null);
        load();
    }, [load]);

    const mark = async (id: string, status: 'read' | 'replied') => {
        const { error } = await supabase.from('inquiries').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
        if (error) return toast(error.message, 'error');
        setItems(list => list?.map(i => (i.id === id ? { ...i, status } : i)) ?? null);
    };

    return (
        <>
            <PageHeader title="Inquiries" />
            <div className="mb-5 flex gap-2">
                {(['received', 'sent'] as const).map(t => (
                    <button key={t} onClick={() => setTab(t)} className={`capitalize ${tab === t ? 'chip-on' : 'chip-off'}`}>{t}</button>
                ))}
            </div>

            {!items ? <Spinner /> : !items.length ? (
                <EmptyState icon={MessageSquare} title={tab === 'received' ? 'No inquiries received' : 'You have not sent any inquiries'} />
            ) : (
                <div className="space-y-3">
                    {items.map(i => (
                        <article key={i.id} className={`card p-5 ${tab === 'received' && i.status === 'new' ? 'border-l-4 !border-l-brand-600' : ''}`}>
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <Link to={`/properties/${i.property_id}`} className="font-bold text-ink hover:text-brand-700">{i.property?.title || 'Property no longer available'}</Link>
                                    <div className="text-xs text-slate-500">
                                        {tab === 'received' ? `${i.name} · ${i.phone} · ${i.email}` : 'Sent by you'} · {formatDate(i.created_at)}
                                    </div>
                                </div>
                                <StatusBadge status={i.status} />
                            </div>
                            <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm">{i.message}</p>
                            {tab === 'received' && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                    <a href={`tel:${i.phone}`} onClick={() => mark(i.id, 'replied')} className="btn-primary btn-sm"><Phone className="h-4 w-4" /> Call</a>
                                    <a href={`https://wa.me/${whatsappNumber(i.phone || '')}`} target="_blank" rel="noopener noreferrer" onClick={() => mark(i.id, 'replied')} className="btn btn-sm bg-[#25D366] text-white"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
                                    <a href={`mailto:${i.email}?subject=${encodeURIComponent(`Re: ${i.property?.title ?? 'your inquiry'}`)}`} onClick={() => mark(i.id, 'replied')} className="btn-outline btn-sm"><Mail className="h-4 w-4" /> Email</a>
                                    {i.status === 'new' && <button onClick={() => mark(i.id, 'read')} className="btn-ghost btn-sm"><CheckCheck className="h-4 w-4" /> Mark as read</button>}
                                </div>
                            )}
                            <Thread inquiry={i} userId={userId!} sent={tab === 'sent'} />
                        </article>
                    ))}
                </div>
            )}
        </>
    );
}
