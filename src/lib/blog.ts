const WP_API = 'https://cms.zameengar.com/wp-json/wp/v2';

export interface WPPost {
    id: number;
    slug: string;
    title: { rendered: string };
    content: { rendered: string };
    excerpt: { rendered: string };
    date: string;
    _embedded?: {
        'wp:featuredmedia'?: { source_url: string; alt_text: string }[];
        author?: { name: string }[];
        'wp:term'?: { name: string }[][];
    };
}

export async function fetchPosts(query: Record<string, string>): Promise<{ posts: WPPost[]; totalPages: number }> {
    const res = await fetch(`${WP_API}/posts?${new URLSearchParams({ _embed: '1', ...query })}`);
    if (!res.ok) throw new Error('Failed to load posts');
    return { posts: await res.json(), totalPages: Number(res.headers.get('X-WP-TotalPages')) || 1 };
}

/** Plain text from WordPress HTML, with entities such as &#8217; decoded. */
export const toText = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';
