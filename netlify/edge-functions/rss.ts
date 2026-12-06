// RSS feed of the latest approved listings: https://zameengar.com/rss.xml
const SUPABASE_URL = "https://oevuvxezmdnvgusveukg.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_i82qW0hOtGAqHt-Q2w3F8g_xfPP4IyU"; // public key, same as the website uses

const escape = (s: string) =>
    s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export default async (request: Request) => {
    const origin = new URL(request.url).origin;
    const response = await fetch(
        `${SUPABASE_URL}/rest/v1/properties?select=id,title,description,city,price,created_at&status=eq.approved&order=created_at.desc&limit=30`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } },
    );
    if (!response.ok) return new Response("Feed unavailable", { status: 502 });
    const rows: { id: string; title: string; description: string | null; city: string; price: number; created_at: string }[] = await response.json();

    const items = rows.map((p) => `
    <item>
      <title>${escape(`${p.title} - ${p.city}`)}</title>
      <link>${origin}/properties/${p.id}</link>
      <guid>${origin}/properties/${p.id}</guid>
      <pubDate>${new Date(p.created_at).toUTCString()}</pubDate>
      <description>${escape(`PKR ${Number(p.price).toLocaleString("en-US")}. ${(p.description ?? "").slice(0, 300)}`)}</description>
    </item>`).join("");

    return new Response(
        `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Zameengar - Latest Properties</title>
    <link>${origin}</link>
    <description>Newly listed properties for sale and rent in Pakistan</description>${items}
  </channel>
</rss>`,
        { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=900" } },
    );
};
