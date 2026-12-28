/* Database door on our own address: relaxobeanbag.com/db/... goes to this store's Supabase project.
   Some internet providers in Bangladesh cannot reach supabase.co directly; they can reach this site.
   It adds no rights of its own: every request still needs the visitor's own key or login, and the
   database's security rules decide. Only the paths the store uses are passed on. */
const DB = 'https://hnjbirlzgmnefpuxrlan.supabase.co';
const ALLOWED = /^\/(rest\/v1\/|auth\/v1\/|storage\/v1\/object\/)/;
const SEND = ['apikey', 'authorization', 'content-type', 'accept', 'prefer', 'range', 'accept-profile', 'content-profile', 'x-client-info', 'x-supabase-api-version', 'x-upsert', 'cache-control'];

export async function onRequest({ request }) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/db/, '');
  if (!ALLOWED.test(path) || path.includes('..')) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  SEND.forEach((k) => { const v = request.headers.get(k); if (v) headers.set(k, v); });
  const body = /^(GET|HEAD)$/.test(request.method) ? undefined : await request.arrayBuffer();
  let r;
  try { r = await fetch(DB + path + url.search, { method: request.method, headers, body, redirect: 'manual' }); }
  catch (e) { return new Response('{"message":"The shop server is not answering. Please try again."}', { status: 502, headers: { 'Content-Type': 'application/json' } }); }
  const out = new Headers();
  ['content-type', 'content-range', 'location', 'x-supabase-api-version', 'retry-after'].forEach((k) => { const v = r.headers.get(k); if (v) out.set(k, v); });
  out.set('X-Content-Type-Options', 'nosniff');
  // photos get a new name each time, so they can be kept; everything else must be fresh
  out.set('Cache-Control', r.ok && request.method === 'GET' && path.startsWith('/storage/v1/object/public/') ? 'public, max-age=31536000, immutable' : 'no-store');
  return new Response(r.body, { status: r.status, headers: out });
}
