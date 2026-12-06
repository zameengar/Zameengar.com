import { useCallback, useEffect, useState } from 'react';
import { Mail, Trash2, Reply } from 'lucide-react';
import { PageHeader, Spinner, EmptyState } from '../../components/ui/bits';
import { useUI } from '../../contexts/UIContext';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../lib/format';

interface Message { id: string; name: string; email: string; subject: string; message: string; created_at: string }

export default function AdminMessages() {
    const { toast, confirm } = useUI();
    const [messages, setMessages] = useState<Message[] | null>(null);
    const [missing, setMissing] = useState(false);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false });
        setMissing(!!error);
        setMessages((data ?? []) as Message[]);
    }, []);

    useEffect(() => { load(); }, [load]);

    const remove = async (id: string) => {
        if (!(await confirm({ title: 'Delete message?', danger: true, confirmLabel: 'Delete' }))) return;
        const { error } = await supabase.from('contact_messages').delete().eq('id', id);
        if (error) return toast(error.message, 'error');
        load();
    };

    return (
        <>
            <PageHeader title="Contact messages" text="Sent through the Contact Us form." />
            {!messages ? <Spinner /> : missing ? (
                <EmptyState icon={Mail} title="Database update needed" text="Run supabase/migrations/0009_security_and_features.sql in the Supabase SQL editor to enable this page." />
            ) : !messages.length ? <EmptyState icon={Mail} title="No messages yet" /> : (
                <div className="space-y-3">
                    {messages.map(m => (
                        <article key={m.id} className="card p-5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <h2 className="font-bold">{m.subject}</h2>
                                    <p className="text-xs text-slate-500">{m.name} · {m.email} · {formatDate(m.created_at)}</p>
                                </div>
                                <div className="flex gap-2">
                                    <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`} className="btn-primary btn-sm"><Reply className="h-4 w-4" /> Reply</a>
                                    <button onClick={() => remove(m.id)} aria-label="Delete message" className="btn-outline btn-sm !text-red-600"><Trash2 className="h-4 w-4" /></button>
                                </div>
                            </div>
                            <p className="mt-3 whitespace-pre-wrap break-words text-sm">{m.message}</p>
                        </article>
                    ))}
                </div>
            )}
        </>
    );
}
