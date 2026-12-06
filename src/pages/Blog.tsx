import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, BookOpen, Search } from 'lucide-react';
import SEO from '../components/SEO';
import { CardSkeletons, EmptyState } from '../components/ui/bits';
import { fetchPosts, toText, type WPPost } from '../lib/blog';
import { formatDate } from '../lib/format';

export default function Blog() {
    const [posts, setPosts] = useState<WPPost[]>([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [input, setInput] = useState('');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(false);
        fetchPosts({ per_page: '9', page: String(page), ...(search ? { search } : {}) })
            .then(r => {
                if (cancelled) return;
                setPosts(current => (page === 1 ? r.posts : [...current, ...r.posts]));
                setTotalPages(r.totalPages);
            })
            .catch(() => { if (!cancelled) setError(true); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [page, search]);

    return (
        <div className="container-x py-10">
            <SEO title="Blog – Real Estate Tips & Insights" description="Real estate news, property investment tips and market insights from Zameengar." url="https://zameengar.com/blog" />
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="section-title">Zameengar Blog</h1>
                    <p className="mt-1 text-slate-500">Real estate tips, market analysis and investment insights.</p>
                </div>
                <form onSubmit={e => { e.preventDefault(); setPosts([]); setPage(1); setSearch(input.trim()); }} className="flex w-full gap-2 sm:w-auto">
                    <input className="input sm:!w-64" placeholder="Search articles" aria-label="Search articles" value={input} onChange={e => setInput(e.target.value)} />
                    <button className="btn-primary" aria-label="Search"><Search className="h-4 w-4" /></button>
                </form>
            </div>

            <div className="mt-8">
                {error ? <EmptyState icon={BookOpen} title="Could not load blog posts" text="Please try again later." />
                    : !loading && !posts.length ? <EmptyState icon={BookOpen} title="No articles found" text={search ? 'Try a different search.' : 'Check back soon.'} />
                        : (
                            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                                {posts.map(post => {
                                    const media = post._embedded?.['wp:featuredmedia']?.[0];
                                    const category = post._embedded?.['wp:term']?.[0]?.[0]?.name;
                                    return (
                                        <Link to={`/blog/${post.slug}`} key={post.id} className="card group flex flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
                                            <div className="relative aspect-video overflow-hidden bg-brand-50">
                                                {media?.source_url
                                                    ? <img src={media.source_url} alt={media.alt_text || ''} loading="lazy" decoding="async" className="h-full w-full object-cover transition group-hover:scale-105" />
                                                    : <div className="grid h-full place-items-center"><BookOpen className="h-12 w-12 text-brand-200" /></div>}
                                                {category && <span className="badge absolute left-3 top-3 bg-white text-ink">{category}</span>}
                                            </div>
                                            <div className="flex flex-1 flex-col p-5">
                                                <h2 className="line-clamp-2 text-lg font-extrabold group-hover:text-brand-700">{toText(post.title.rendered)}</h2>
                                                <p className="mt-2 line-clamp-3 flex-1 text-sm text-slate-500">{toText(post.excerpt.rendered)}</p>
                                                <span className="mt-4 flex items-center gap-1.5 text-xs text-slate-400"><Calendar className="h-3.5 w-3.5" /> {formatDate(post.date)}</span>
                                            </div>
                                        </Link>
                                    );
                                })}
                                {loading && <CardSkeletons count={3} />}
                            </div>
                        )}
            </div>

            {!loading && !error && page < totalPages && (
                <div className="mt-8 text-center"><button onClick={() => setPage(p => p + 1)} className="btn-outline">Load more</button></div>
            )}
        </div>
    );
}
