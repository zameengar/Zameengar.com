import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building, MapPin, Phone, MessageCircle } from 'lucide-react';
import SEO from '../components/SEO';
import { EmptyState, Spinner } from '../components/ui/bits';
import { supabase } from '../lib/supabase';
import { formatPrice, whatsappNumber } from '../lib/format';
import type { Project } from '../lib/types';

export default function Projects() {
    const [projects, setProjects] = useState<Project[] | null>(null);
    const [city, setCity] = useState('');

    useEffect(() => {
        // An error here means the projects table has not been created yet: show the empty state
        supabase.from('projects').select('*').eq('is_active', true).order('created_at', { ascending: false })
            .then(({ data }) => setProjects((data ?? []) as Project[]));
    }, []);

    const cities = [...new Set((projects ?? []).map(p => p.city))].sort();
    const shown = (projects ?? []).filter(p => !city || p.city === city);

    return (
        <div className="container-x py-8">
            <SEO title="New Projects" description="New housing and commercial projects in Pakistan." url="https://zameengar.com/projects" />
            <h1 className="section-title">New Projects</h1>
            <p className="mt-1 text-slate-500">Housing societies, apartment towers and commercial developments.</p>

            {cities.length > 1 && (
                <div className="mt-5 flex flex-wrap gap-2">
                    {['', ...cities].map(c => <button key={c} onClick={() => setCity(c)} className={city === c ? 'chip-on' : 'chip-off'}>{c || 'All cities'}</button>)}
                </div>
            )}

            <div className="mt-6">
                {!projects ? <Spinner /> : shown.length === 0 ? (
                    <EmptyState icon={Building} title="No projects published yet" text="Are you a developer? Showcase your project to buyers on Zameengar."
                        action={<Link to="/contact?subject=List%20my%20project" className="btn-primary">List your project</Link>} />
                ) : (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {shown.map(p => (
                            <article key={p.id} className="card flex flex-col overflow-hidden">
                                <div className="aspect-video bg-slate-100">
                                    {p.image_url
                                        ? <img src={p.image_url} alt={p.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                                        : <div className="grid h-full place-items-center text-slate-300"><Building className="h-12 w-12" /></div>}
                                </div>
                                <div className="flex flex-1 flex-col p-5">
                                    <h2 className="text-lg font-extrabold">{p.name}</h2>
                                    {p.developer && <p className="text-xs font-semibold uppercase text-slate-400">by {p.developer}</p>}
                                    <p className="mt-2 flex items-center gap-1 text-sm text-slate-500"><MapPin className="h-4 w-4" /> {[p.location, p.city].filter(Boolean).join(', ')}</p>
                                    {p.description && <p className="mt-2 line-clamp-3 text-sm">{p.description}</p>}
                                    <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                                        <span className="font-extrabold text-brand-800">{p.starting_price ? `From ${formatPrice(p.starting_price)}` : 'Price on request'}</span>
                                        {p.contact_phone && (
                                            <span className="flex gap-2">
                                                <a href={`tel:${p.contact_phone}`} className="btn-primary btn-sm" aria-label={`Call about ${p.name}`}><Phone className="h-4 w-4" /></a>
                                                <a href={`https://wa.me/${whatsappNumber(p.contact_phone)}`} target="_blank" rel="noopener noreferrer" className="btn btn-sm bg-[#25D366] text-white" aria-label={`WhatsApp about ${p.name}`}><MessageCircle className="h-4 w-4" /></a>
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
