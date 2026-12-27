/* Shop and review photos on our own address: /img/media/... and /img/reviews/...
   Kept at Cloudflare and in the browser for a year (every new photo gets a new name). */
const DB = 'https://hnjbirlzgmnefpuxrlan.supabase.co/storage/v1/object/public/';
export async function onRequestGet({ request, params, waitUntil }) {
  const path = (params.path || []).join('/');
  if (!/^(media|reviews)\/[A-Za-z0-9_\-/.]{3,200}\.(webp|jpe?g|png)$/i.test(path) || path.includes('..')) return new Response('Not found', { status: 404 });
  const url = new URL(request.url); const key = new Request(url.origin + url.pathname); const cache = caches.default;
  const hit = await cache.match(key); if (hit) return hit;
  const r = await fetch(DB + path); const type = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\/(webp|jpeg|png)$/.test(type)) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const res = new Response(r.body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  waitUntil(cache.put(key, res.clone())); return res;
}
