/* Runs at Cloudflare when someone opens the store's home page. It puts the shop data and the first banner inside
   the page, so the first screen appears without waiting for the scripts and the database.
   If anything goes wrong, the plain page is sent and the store loads the usual way. */
const DB = 'https://hnjbirlzgmnefpuxrlan.supabase.co';
const KEY = 'sb_publishable_2EdTl0q4hO4tqxAAWW7SBQ_Pk8uW-P2'; // public key, the same one as in supabase-config.js
const FRESH = 20; // seconds; after that the saved copy is still used once while a new one is fetched
const HERO_SIZES = '(max-width: 1240px) 100vw, 1240px';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function pull(cache, key) {
  const r = await fetch(DB + '/rest/v1/store_docs?select=data&key=eq.public', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY }, signal: AbortSignal.timeout(1500) });
  if (!r.ok) throw new Error('db ' + r.status);
  const rows = await r.json(); const d = rows[0] && rows[0].data;
  if (!d || !Array.isArray(d.products)) throw new Error('empty');
  await cache.put(key, new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=600', 'x-at': String(Date.now()) } }));
  return d;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const page = await env.ASSETS.fetch(request);
  if (page.status !== 200) return page;
  try {
    const cache = caches.default; const key = new Request(new URL('/__shop-data', request.url).toString());
    let d; const hit = await cache.match(key);
    if (hit) { d = await hit.json(); if (Date.now() - Number(hit.headers.get('x-at')) > FRESH * 1000) waitUntil(pull(cache, key).catch(() => {})); } else d = await pull(cache, key);
    const s = (((d.site || {}).slides) || [])[0]; let head = ''; let hero = '';
    if (s && /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/media\//.test(s.image || '')) {
      const big = s.image.replace(/^https:\/\/[^/]+\/storage\/v1\/object\/public\//, '/img/'); const re = /\.w\.(webp|jpg)$/;
      const set = re.test(big) ? `${big.replace(re, '.w-s.$1')} 900w, ${big} 1600w` : '';
      head = `<script>if(!/^#\\/[a-z]/.test(location.hash)){var l=document.createElement('link');l.rel='preload';l.as='image';l.fetchPriority='high';${set ? `l.imageSrcset=${JSON.stringify(set).replace(/</g, '\\u003c')};l.imageSizes='${HERO_SIZES}';` : `l.href=${JSON.stringify(big).replace(/</g, '\\u003c')};`}document.head.appendChild(l)}</script>`;
      hero = `<section class="slider pre"><div class="slide has-photo on" style="--bg:${esc(s.bg)};--fg:#FBF6F0;--ac:#F2A93B"><img class="slide-bg" alt="" src="${esc(big)}"${set ? ` srcset="${esc(set)}"` : ''} sizes="${HERO_SIZES}" fetchpriority="high"><div class="slide-copy">${s.kicker ? `<p class="slide-kicker">${esc(s.kicker)}</p>` : ''}<h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>${s.cta ? `<a class="btn slide-btn" href="${esc(/^(#|\/|https:)/.test(s.link || '') ? s.link : '#/shop')}">${esc(s.cta)}</a>` : ''}</div></div></section>`;
    }
    const data = `<script type="application/json" id="shop-data">${JSON.stringify(d).replace(/</g, '\\u003c')}</script>`;
    const out = new HTMLRewriter()
      .on('head', { element(e) { if (head) e.append(head, { html: true }); } })
      .on('main#app', { element(e) { if (hero) e.setInnerContent(hero, { html: true }); e.after(data, { html: true }); } })
      .on('script#early', { element(e) { e.remove(); } })
      .transform(page);
    const res = new Response(out.body, out); res.headers.delete('ETag'); res.headers.set('Cache-Control', 'no-cache'); return res;
  } catch (e) { return env.ASSETS.fetch(request); }
}
