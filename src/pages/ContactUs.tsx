import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import SEO from '../components/SEO';
import { supabase } from '../lib/supabase';

export default function ContactUs() {
    const [params] = useSearchParams();
    const [form, setForm] = useState({ name: '', email: '', subject: params.get('subject') ?? '', message: '' });
    const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>(params.get('success') === 'true' ? 'sent' : 'idle');

    const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm(f => ({ ...f, [key]: e.target.value }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setState('sending');
        // Saved to the database (admins read it under Messages); Netlify Forms is the backup in production.
        const { error } = await supabase.from('contact_messages').insert(form);
        if (!error) return setState('sent');
        try {
            const res = await fetch('/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ 'form-name': 'contact', ...form }).toString(),
            });
            setState(res.ok ? 'sent' : 'failed');
        } catch {
            setState('failed');
        }
    };

    return (
        <div className="container-x max-w-2xl py-10">
            <SEO title="Contact Us" description="Get in touch with the Zameengar team for inquiries, feedback or assistance." url="https://zameengar.com/contact" />
            <h1 className="section-title text-center">Contact Us</h1>
            <p className="mt-2 text-center text-slate-500">Questions, feedback or advertising: send us a message.</p>

            <div className="card mt-8 p-6 md:p-8">
                {state === 'sent' ? (
                    <div className="py-6 text-center">
                        <CheckCircle2 className="mx-auto h-12 w-12 text-brand-600" />
                        <h2 className="mt-3 text-lg font-extrabold">Message sent</h2>
                        <p className="mt-1 text-sm text-slate-500">Thank you for reaching out. Our team will get back to you.</p>
                        <button onClick={() => { setForm({ name: '', email: '', subject: '', message: '' }); setState('idle'); }} className="btn-outline mt-5">Send another</button>
                    </div>
                ) : (
                    <form onSubmit={submit} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <label><span className="label">Full name</span><input className="input" required value={form.name} onChange={set('name')} /></label>
                            <label><span className="label">Email</span><input className="input" type="email" required value={form.email} onChange={set('email')} /></label>
                        </div>
                        <label className="block"><span className="label">Subject</span><input className="input" required value={form.subject} onChange={set('subject')} /></label>
                        <label className="block"><span className="label">Message</span><textarea className="input" rows={6} minLength={15} required value={form.message} onChange={set('message')} /></label>
                        {state === 'failed' && (
                            <p className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-5 w-5 shrink-0" /> Your message could not be sent. Please try again later.</p>
                        )}
                        <button type="submit" disabled={state === 'sending'} className="btn-primary w-full">{state === 'sending' ? 'Sending…' : 'Send message'}</button>
                    </form>
                )}
            </div>
        </div>
    );
}
