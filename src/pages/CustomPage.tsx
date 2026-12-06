import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import SEO from '../components/SEO';
import NotFound from './NotFound';
import { Spinner } from '../components/ui/bits';
import { supabase } from '../lib/supabase';

/** Plain text with "## headings" and "- lists". Never rendered as HTML, so it cannot inject scripts. */
function Body({ text }: { text: string }) {
    return (
        <div className="rich">
            {text.replace(/\r/g, '').split(/\n{2,}/).map((block, i) => {
                if (block.startsWith('## ')) return <h2 key={i}>{block.slice(3)}</h2>;
                const lines = block.split('\n');
                if (lines.every(l => l.startsWith('- '))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>;
                return <p key={i} className="whitespace-pre-line">{block}</p>;
            })}
        </div>
    );
}

export default function CustomPage() {
    const { slug } = useParams();
    const [page, setPage] = useState<{ title: string; body: string } | null | undefined>(undefined);

    useEffect(() => {
        setPage(undefined);
        supabase.from('pages').select('title, body').eq('slug', slug).eq('is_published', true).maybeSingle()
            .then(({ data }) => setPage(data));
    }, [slug]);

    if (page === undefined) return <Spinner />;
    if (!page) return <NotFound />;
    return (
        <article className="container-x max-w-3xl py-10">
            <SEO title={page.title} description={page.body.slice(0, 150)} url={`https://zameengar.com/pages/${slug}`} />
            <h1 className="section-title mb-6">{page.title}</h1>
            <Body text={page.body} />
        </article>
    );
}
