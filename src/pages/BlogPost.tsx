import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Calendar, User, ArrowLeft, Tag } from 'lucide-react';
import SEO from '../components/SEO';
import { EmptyState, Spinner } from '../components/ui/bits';
import { fetchPosts, toText, type WPPost } from '../lib/blog';
import { formatDate } from '../lib/format';

export default function BlogPost() {
    const { slug = '' } = useParams();
    const [post, setPost] = useState<WPPost | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        fetchPosts({ slug })
            .then(r => setPost(r.posts[0] ?? null))
            .catch(() => setPost(null))
            .finally(() => setLoading(false));
    }, [slug]);

    if (loading) return <Spinner label="Loading article…" />;
    if (!post) {
        return <div className="container-x py-16"><EmptyState title="Article not available" action={<Link to="/blog" className="btn-primary">Back to blog</Link>} /></div>;
    }

    const media = post._embedded?.['wp:featuredmedia']?.[0];
    const [categories = [], tags = []] = post._embedded?.['wp:term'] ?? [];
    const title = toText(post.title.rendered);

    return (
        <div className="container-x max-w-3xl py-8">
            <SEO title={title} description={toText(post.excerpt.rendered).slice(0, 160)} url={`https://zameengar.com/blog/${post.slug}`} image={media?.source_url} />
            <Link to="/blog" className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-brand-700"><ArrowLeft className="h-4 w-4" /> Back to blog</Link>
            <article className="card overflow-hidden">
                {media?.source_url && <img src={media.source_url} alt={media.alt_text || title} className="max-h-80 w-full object-cover" />}
                <div className="p-6 md:p-10">
                    <div className="mb-3 flex flex-wrap gap-2">
                        {categories.map(c => <span key={c.name} className="badge bg-brand-100 text-brand-800">{c.name}</span>)}
                    </div>
                    <h1 className="text-2xl font-extrabold leading-tight md:text-4xl">{title}</h1>
                    <div className="mb-6 mt-4 flex flex-wrap gap-4 border-b border-slate-100 pb-5 text-sm text-slate-500">
                        <span className="flex items-center gap-1.5"><User className="h-4 w-4" /> {post._embedded?.author?.[0]?.name ?? 'Zameengar Team'}</span>
                        <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" /> {formatDate(post.date)}</span>
                    </div>
                    {/* HTML authored in Zameengar's own WordPress CMS */}
                    <div className="rich break-words" dangerouslySetInnerHTML={{ __html: post.content.rendered }} />
                    {tags.length > 0 && (
                        <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-5">
                            <Tag className="h-4 w-4 text-slate-400" />
                            {tags.map(t => <span key={t.name} className="badge bg-slate-100 text-slate-600">{t.name}</span>)}
                        </div>
                    )}
                </div>
            </article>
        </div>
    );
}
