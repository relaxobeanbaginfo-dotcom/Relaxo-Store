/* Relaxo demo storefront. Sample data only. All state is kept in this browser (localStorage). */
(function () {
  const ROOMS = [
    { label: 'All', tag: '' }, { label: 'Lounge', tag: 'lounge' }, { label: 'Reading corner', tag: 'reading' },
    { label: 'Gaming room', tag: 'gaming' }, { label: 'Kids room', tag: 'kids' }, { label: 'Office', tag: 'office' },
  ];

  'use strict';

  // Short ad links: /l/offer-name opens the landing page #/l/offer-name (the ad's ?utm_… stays)
  (function () {
    const pm = location.pathname.match(/^\/l\/([a-z0-9-]+)\/?$/i);
    if (pm && history.replaceState) history.replaceState(null, '', '/' + location.search + '#/l/' + pm[1].toLowerCase());
  })();
  const R = window.RELAXO_DATA;
  const KEY = 'relaxo-demo-v1';
  const ADMIN_PAGE = !!window.RELAXO_ADMIN_PAGE; // relaxobeanbag.com/admin
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '৳ ' + Math.round(n).toLocaleString('en-US');
  const today = () => new Date().toISOString().slice(0, 10);
  const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false)).toString();
  const PAY = { cod: 'Cash on delivery', bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', card: 'Card', po: 'Purchase order' };
  const BE = window.RELAXO_BE && window.RELAXO_BE.active ? window.RELAXO_BE : null;

  let deferredInstall = null;
  let chatOpen = false;
  let flash = '';

  /* ---------- storage ---------- */
  const DEFAULT_SLIDES = [
    { kicker: 'New arrival', title: 'Classic bean bags', text: 'Soft, deep and made for long evenings.', cta: 'Shop classic', link: '#/shop?tag=classic', bg: '#1D2B4F', kind: 'classic', image: '' },
    { kicker: 'Gaming room', title: 'Sit back. Play longer.', text: 'Tall back support for long sessions.', cta: 'Shop gaming', link: '#/shop?tag=gaming', bg: '#3E6B5C', kind: 'gaming', image: '' },
    { kicker: 'Bundle offer', title: 'Save 10% on bundles', text: 'Bean bag, cover and refill together.', cta: 'View bundles', link: '#/bundles', bg: '#F2A93B', kind: 'lounge', image: '' },
  ];
  function defaultSite() {
    return {
      offer: '', note: '',
      about: 'Comfy bean bags for every room, delivered all over Bangladesh.',
      address: 'Malancho, Keraniganj, Dhaka', phone: '01873990004', email: 'relaxobeanbag@gmail.com', facebook: 'https://www.facebook.com/share/1DvjqELtTZ/', whatsapp: '8801873990004',
      slides: JSON.parse(JSON.stringify(DEFAULT_SLIDES)),
      show: { categories: true, best: true, all: true, trust: true, business: true },
      chatOnline: true, chatGreeting: 'Hi! Ask us anything about bean bags, delivery or your order.',
    };
  }
  function returnPolicyDraft(st) {
    const r = st.returns;
    if (!r.on) return `${st.businessName} does not accept returns or exchanges, except when an item arrives damaged or is not what you ordered. In that case, contact us on the day of delivery with your order number and photos, and we will arrange a replacement.`;
    return [
      `You can ask to return or exchange an item within ${r.days} day${r.days == 1 ? '' : 's'} of delivery.`,
      'The item must be unused, clean, with all parts and the original packaging.',
      'Damaged or wrong items: tell us on the day of delivery with photos, and we will replace them at no cost.',
      `Return delivery is paid by ${r.shipPaidBy === 'Relaxo' ? st.businessName : r.shipPaidBy === 'Depends' ? 'the customer, unless the item was damaged or wrong' : 'the customer'}.`,
      `Approved refunds are given as ${String(r.refund || 'store credit').toLowerCase()}.`,
      'Custom or made-to-order items, and items bought on clearance, cannot be returned unless they arrive damaged.',
      'To start a return, use the Returns page or call us with your order number.',
    ].join('\n\n');
  }
  function defaultSettings(s) {
    const st = {
      businessName: 'Relaxo Bean Bag',
      zones: (s && s.shipping ? s.shipping : [{ zone: 'Dhaka', fee: 60, eta: '1 day' }, { zone: 'Outside Dhaka', fee: 120, eta: '2–3 days' }]).map((z) => ({ zone: z.zone === 'Dhaka' ? 'Inside Dhaka' : z.zone, fee: z.fee, eta: z.eta })),
      freeOver: 0, freeAll: false, codFee: (s && s.codFee) || 0, pickup: false,
      returns: { on: true, days: 1, refund: 'Store credit', shipPaidBy: 'Customer', policy: '' },
      pay: {
        cod: { on: true },
        bkash: { on: true, number: '', type: 'Personal' },
        nagad: { on: true, number: '', type: 'Personal' },
        rocket: { on: true, number: '', type: 'Personal' },
        advanceOutside: 0,
      },
      wholesale: { on: true, minQty: 10, pct: 5 },
      loyalty: { on: true, earnPer100: 1, pointValue: 0.5, minRedeem: 100 },
      gift: { on: true, amounts: [1000, 2000, 5000] },
      steadfast: { on: false, connected: false, keyHint: '', testedAt: '' },
      features: Object.assign({}, FEATURE_DEFAULTS),
      pixel: { on: false, id: '' },
    };
    st.returns.policy = returnPolicyDraft(st);
    return st;
  }
  /* Feature switches (Admin -> Features on/off). New keys get these defaults. */
  const FEATURE_DEFAULTS = { landing: true, drafts: true, fraud: true, blockRiskyCod: false, riskCancels: 2, whatsappBtn: true, chat: true, wishlist: true, compare: true };
  function migrate(s) {
    if (!s.settings) s.settings = defaultSettings(s);
    if (!s.settings.features) s.settings.features = Object.assign({}, FEATURE_DEFAULTS);
    if (!s.settings.pixel) s.settings.pixel = { on: false, id: '' };
    if (!Array.isArray(s.landings)) s.landings = [];
    if (!Array.isArray(s.drafts)) s.drafts = [];
    if (s.staff && s.staff[0] && s.staff[0].name === 'Sample owner') Object.assign(s.staff[0], { name: 'Nazmul Hasan', email: 'relaxobeanbaginfo@gmail.com' });
    if (s.site && s.site.phone === '01000-000000') Object.assign(s.site, { address: 'Malancho, Keraniganj, Dhaka', phone: '01873990004', email: 'relaxobeanbag@gmail.com', facebook: 'https://www.facebook.com/share/1DvjqELtTZ/', whatsapp: '8801873990004' });
    if (!s.categories) s.categories = JSON.parse(JSON.stringify(R.CATEGORIES));
    if (!s.site) s.site = defaultSite();
    const d = defaultSite();
    Object.keys(d).forEach((k) => { if (s.site[k] === undefined) s.site[k] = d[k]; });
    if (!s.chatMeta) s.chatMeta = {};
    return s;
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.version === 1 && Array.isArray(s.products)) return migrate(s);
    } catch (e) { /* fall through to fresh sample data */ }
    return reset();
  }
  function reset() { const s = migrate(R.seed()); localStorage.setItem(KEY, JSON.stringify(s)); return s; }
  let state = load();
  function save() {
    if (BE) BE.queuePush(state);
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { if (BE) return true; toast('Storage is full. Use smaller photos or remove some.'); return false; }
  }
  function replaceState(s) { state = migrate(s); save(); render(); }
  function track(name, params) {
    state.events.push({ name, params: params || {}, at: new Date().toISOString() });
    if (state.events.length > 2000) state.events.splice(0, state.events.length - 2000);
    pixelEvent(name, params || {});
    visit.event(name, params || {});
  }

  /* ---------- Facebook Pixel ---------- */
  let pixelReady = '';
  function pixelId() { const px = (state.settings && state.settings.pixel) || {}; return px.on && /^\d{6,20}$/.test(String(px.id || '')) ? String(px.id) : ''; }
  function loadPixel() {
    const id = pixelId();
    if (!id || (location.hash || '').indexOf('#/admin') === 0) return;
    const here = (location.hash || '#/').split('?')[0];
    if (pixelReady === id) { if (here !== loadPixel.last && typeof window.fbq === 'function') { loadPixel.last = here; window.fbq('track', 'PageView'); } return; }
    pixelReady = id; loadPixel.last = here;
    /* Facebook's standard loader */
    (function (f, b, e, v, n, t, sc) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; sc = b.getElementsByTagName(e)[0]; let done = false; const go = () => { if (done) return; done = true; sc.parentNode.insertBefore(t, sc); }; if (/^#\/(l\/|checkout|order)/.test(location.hash)) go(); else { afterLoad(go, 4500); ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach((x) => f.addEventListener(x, go, { once: true, passive: true })); f.addEventListener('pagehide', go, { once: true }); } })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', id);
    window.fbq('track', 'PageView');
  }
  function pixelEvent(name, prm) {
    if (!pixelId() || typeof window.fbq !== 'function') return;
    const p = prm.productId ? productById(prm.productId) : null;
    const one = (x) => (x ? { content_ids: [x.id], content_name: x.name, content_type: 'product', value: x.price, currency: 'BDT' } : {});
    try {
      if (name === 'view_item') window.fbq('track', 'ViewContent', one(p));
      else if (name === 'add_to_cart') window.fbq('track', 'AddToCart', Object.assign(one(p), p ? { value: vPrice(p, variantOf(p, prm.variantId)) * (prm.qty || 1) } : {}));
      else if (name === 'begin_checkout') window.fbq('track', 'InitiateCheckout', { num_items: prm.items || 1, value: prm.value || 0, currency: 'BDT' });
      else if (name === 'search') window.fbq('track', 'Search', { search_string: prm.q || '' });
      else if (name === 'purchase') window.fbq('track', 'Purchase', { value: prm.value || 0, currency: 'BDT', content_ids: prm.ids || [], content_type: 'product', num_items: prm.n || 1 }, { eventID: prm.orderId });
    } catch (e) { /* ignore */ }
  }

  /* ---------- visit counting for the visitor report: a random ID, no name, number or IP address ---------- */
  const visit = (() => {
    const KV = 'relaxo-visit', KW = 'relaxo-visitor'; let v = null, on = false, seen = Date.now(), sent = '', sentAt = 0, lastPage = '';
    const rid = () => { let t = ''; const a = new Uint8Array(12); (window.crypto || { getRandomValues: (x) => x.forEach((_, i) => { x[i] = Math.random() * 256; }) }).getRandomValues(a); a.forEach((b) => { t += (b % 36).toString(36); }); return Date.now().toString(36) + t; };
    function from() {
      const q = new URLSearchParams(location.search), hq = hashParams(); const g = (k) => (q.get(k) || hq.get(k) || '').trim();
      const src = g('utm_source'), med = g('utm_medium'), camp = g('utm_campaign') || g('campaign_id'); let ref = ''; try { ref = new URL(document.referrer).hostname; } catch (e) { /* none */ }
      if (ref === location.hostname) ref = '';
      const paid = /^(paid|cpc|ppc|ads?|paid[-_ ]?social)$/i.test(med) || !!(g('ad_id') || g('adset_id') || g('campaign_id'));
      const fb = /^(facebook|fb|ig|instagram|meta|an|msg)$/i.test(src) || !!g('fbclid') || /(^|\.)(facebook|instagram|fb|messenger)\.(com|me)$/.test(ref);
      const tagged = !!(src || med || camp || g('fbclid') || g('gclid'));
      const kind = fb ? (paid ? 'fb_ad' : 'fb') : g('gclid') || paid ? 'other_ad' : /(^|\.)google\./.test(ref) || /^google$/i.test(src) ? 'google' : ref || src ? 'other' : 'direct';
      return { kind, camp: camp.slice(0, 80), tagged };
    }
    const keep = () => { try { sessionStorage.setItem(KV, JSON.stringify(v)); } catch (e) { /* ignore */ } };
    function send(leaving) {
      if (!on || !BE || !BE.visitPing || serverV < 9) return;
      const dr = (() => { try { return sessionStorage.getItem('relaxo-draft') || ''; } catch (e) { return ''; } })();
      const body = { id: v.id, visitor: v.who, src: v.src, campaign: v.camp, device: v.dev, entry: v.entry, secs: v.secs, pages: v.pages, products: v.prods.length, cart: v.cart, checkout: v.checkout, draft: v.checkout ? (v.draft = v.draft || dr) || null : null, order: v.order };
      const key = JSON.stringify(Object.assign({}, body, { secs: 0 })); if (key === sent && body.secs - sentAt < 5) return; sent = key; sentAt = body.secs; BE.visitPing(body, leaving);
    }
    function start() {
      let staff = false; try { staff = localStorage.getItem('relaxo-staff') === '1'; } catch (e) { /* ignore */ }
      if (ADMIN_PAGE || !BE || staff || navigator.webdriver && !window.RELAXO_COUNT_TESTS || /bot|crawl|spider|preview|lighthouse|facebookexternalhit/i.test(navigator.userAgent)) return;
      const f = from(); let who = '';
      try { v = JSON.parse(sessionStorage.getItem(KV) || 'null'); who = localStorage.getItem(KW) || ''; } catch (e) { v = null; }
      if (!who) { who = rid(); try { localStorage.setItem(KW, who); } catch (e) { /* ignore */ } }
      if (!v || Date.now() - v.at > 18e5 || (f.tagged && (f.kind !== v.src || f.camp !== v.camp))) v = { id: rid(), who, src: f.kind, camp: f.camp, dev: window.innerWidth < 761 ? 'phone' : 'computer', entry: (location.hash || '#/').split('?')[0].slice(1, 81), secs: 0, pages: 0, prods: [], cart: false, checkout: false, order: null, at: Date.now() };
      on = true; page();
      ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((n) => window.addEventListener(n, () => { seen = Date.now(); }, { passive: true }));
      setInterval(() => { if (document.hidden || Date.now() - seen > 60000) return; v.secs++; v.at = Date.now(); if (v.secs % 5 === 0) keep(); if (v.secs === 5 || v.secs === 60 || v.secs % 300 === 0) send(); }, 1000); // counts only while the page is in use
      document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); send(true); } else seen = Date.now(); });
      window.addEventListener('pagehide', () => { keep(); send(true); });
    }
    function page() { if (!on) return; const h = (location.hash || '#/').split('?')[0]; if (h !== lastPage) { lastPage = h; v.pages++; seen = Date.now(); } }
    function event(name, p) {
      if (!on) return;
      if (name === 'view_item' && p.productId && !v.prods.includes(p.productId)) v.prods.push(p.productId);
      else if (name === 'add_to_cart') v.cart = true;
      else if (name === 'begin_checkout') { v.checkout = true; try { v.draft = sessionStorage.getItem('relaxo-draft') || v.draft; } catch (e) { /* ignore */ } } else if (name === 'purchase') v.order = p.orderId; else return;
      keep(); if (name !== 'view_item') setTimeout(send, 300);
    }
    return { start, page, event };
  })();

  /* ---------- where the visitor came from (Facebook ad, landing page) ---------- */
  const SRC_KEY = 'relaxo-src';
  function captureSource() {
    const q = new URLSearchParams(location.search);
    const hq = hashParams();
    const get = (k) => q.get(k) || hq.get(k) || '';
    const lm = (location.hash || '').match(/^#\/l\/([^/?]+)/);
    const fbclid = get('fbclid');
    const src = get('utm_source') || (fbclid ? 'facebook' : '');
    if (!src && !lm) return;
    let old = {}; try { old = JSON.parse(localStorage.getItem(SRC_KEY) || '{}'); } catch (e) { /* ignore */ }
    const s = {
      source: src || old.source || 'direct', medium: get('utm_medium') || (src ? '' : old.medium || ''), campaign: get('utm_campaign') || (src ? '' : old.campaign || ''),
      content: get('utm_content') || (src ? '' : old.content || ''), fbclid: fbclid || old.fbclid || '', landing: lm ? decodeURIComponent(lm[1]) : old.landing || '',
      at: new Date().toISOString(),
    };
    if (fbclid) s.fbc = 'fb.1.' + Date.now() + '.' + fbclid;
    else if (old.fbc) s.fbc = old.fbc;
    try { localStorage.setItem(SRC_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  }
  function orderSource() {
    let s = null; try { s = JSON.parse(localStorage.getItem(SRC_KEY) || 'null'); } catch (e) { /* ignore */ }
    if (!s || Date.now() - new Date(s.at).getTime() > 7 * 864e5) return null; // last ad click in the past 7 days
    const out = {}; ['source', 'medium', 'campaign', 'content', 'landing'].forEach((k) => { if (s[k]) out[k] = String(s[k]).slice(0, 80); });
    return Object.keys(out).length ? out : null;
  }
  function fbData() {
    const ck = (n) => { const m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; };
    let s = {}; try { s = JSON.parse(localStorage.getItem(SRC_KEY) || '{}'); } catch (e) { /* ignore */ }
    return { fbp: ck('_fbp'), fbc: ck('_fbc') || s.fbc || '', ua: navigator.userAgent.slice(0, 400), url: location.href.slice(0, 500) };
  }
  function queueEmail(key, to, subject) {
    const t = state.emailTemplates.find((x) => x.key === key);
    if (!t || !t.enabled) return;
    state.emailLog.unshift({ at: new Date().toISOString(), template: t.name, to, subject, status: 'Simulated (not sent)' });
    state.emailLog = state.emailLog.slice(0, 200);
  }
  function fireWebhook(event, payload) {
    state.webhooks.filter((w) => w.active && (w.event === event || w.event === '*')).forEach((w) => {
      state.webhookLog.unshift({ at: new Date().toISOString(), url: w.url, event, status: 'Simulated (not sent)', payload: JSON.stringify(payload) });
    });
    state.webhookLog = state.webhookLog.slice(0, 200);
  }
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 3000);
  }
  function setMeta(title, desc) {
    document.title = title;
    let m = document.querySelector('meta[name=description]');
    if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); }
    m.content = desc || '';
  }
  function hashParams() {
    const i = location.hash.indexOf('?');
    return new URLSearchParams(i >= 0 ? location.hash.slice(i + 1) : '');
  }

  /* ---------- catalog and cart helpers ---------- */
  const productBySlug = (slug) => state.products.find((p) => p.slug === slug);
  const productById = (id) => state.products.find((p) => p.id === id);
  const shopProducts = () => state.products.filter((p) => !p.hidden); // what customers can see
  const ON_SITE = /^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const picked = (flag, rank) => shopProducts().filter((p) => p[flag]).sort((a, b) => (a[rank] || 999) - (b[rank] || 999));
  // New arrivals and Popular products: chosen in the admin; when nothing is chosen the store fills them by itself
  const newArrivals = () => { const l = picked('newPick', 'newRank'); return (l.length ? l : [...shopProducts()].reverse()).slice(0, l.length ? 12 : 8); };
  const popularProducts = () => { const l = picked('popPick', 'popRank'); return (l.length ? l : [...shopProducts()].sort((a, b) => (b.reviewCount || 0) - (a.reviewCount || 0))).slice(0, l.length ? 12 : 8); };
  const bestSellers = () => shopProducts().filter((p) => p.bestSeller).sort((a, b) => (a.bestRank || 999) - (b.bestRank || 999)); // chosen in Admin → Best sellers
  const buyVariant = (p) => p.variants.find((v) => v.stock > 0) || p.variants[0];
  const stockOf = (p) => p.variants.reduce((a, v) => a + v.stock, 0);
  const variantOf = (p, vid) => p.variants.find((v) => v.id === vid) || p.variants[0];
  const catName = (slug) => (state.categories.find((c) => c.slug === slug) || { name: 'All products' }).name;
  const ST = () => state.settings;
  const FT = () => Object.assign({}, FEATURE_DEFAULTS, ST().features || {});
  const isBusiness = () => !!(ST().wholesale.on && state.account.business && !state.account.pending);
  /* An option (size, colour) can carry its own price; without one it uses the product's price. */
  const vPrice = (p, v) => (v && Number(v.price) > 0 ? Number(v.price) : p.price);
  const vWas = (p, v) => { const c = Number(v && Number(v.price) > 0 ? v.compareAt : p.compareAt) || 0; return c > vPrice(p, v) ? c : 0; };
  const priceSpan = (p) => { const a = p.variants.map((v) => vPrice(p, v)); return { min: Math.min(...a), max: Math.max(...a) }; };
  const vName = (v) => (v && v.label && v.label !== 'Standard' ? v.label : '');
  const unitPrice = (p, qty, v) => { const b = vPrice(p, v); return isBusiness() && qty >= ST().wholesale.minQty ? Math.round(b * (1 - ST().wholesale.pct / 100)) : b; };
  const MANUAL = { bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket' };
  const payOptions = () => [['cod', 'Cash on delivery'], ...Object.keys(MANUAL).map((k) => [k, MANUAL[k]])].filter(([k]) => ST().pay[k] && ST().pay[k].on && (k === 'cod' || ST().pay[k].number));
  const reviewsFor = (pid) => state.reviews.filter((r) => r.productId === pid && r.status === 'approved');
  const starText = (r) => '★'.repeat(r) + '☆'.repeat(5 - r);

  function addToCart(pid, vid, qty, from) {
    const p = productById(pid);
    if (!p) return false;
    const v = variantOf(p, vid);
    if (v.stock <= 0) { toast('That option is out of stock.'); return false; }
    const line = state.cart.find((l) => l.key === v.id);
    const want = (line ? line.qty : 0) + qty;
    if (want > v.stock) { toast(`Only ${v.stock} left in stock.`); return false; }
    if (line) line.qty = want; else state.cart.push({ key: v.id, productId: p.id, variantId: v.id, qty });
    track('add_to_cart', { productId: p.id, variantId: v.id, qty });
    save();
    flyToCart(p, from);
    cartPop(p, v, qty);
    drawCartCount();
    return true;
  }
  /* Update the cart numbers in place, so the page never jumps or loses what was picked. */
  function drawCartCount() {
    const n = state.cart.reduce((a, l) => a + l.qty, 0);
    document.querySelectorAll('.tools .bag b, .bottom-nav a[href="#/cart"] b').forEach((el) => { el.textContent = n; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); });
    const t = document.querySelector('.mini-cart .mc-top span'); if (t) t.textContent = `${n} item${n === 1 ? '' : 's'}`;
    const m = document.querySelector('.mini-cart .mc-total'); if (m) m.textContent = money(cartSubtotal());
    const mc = document.querySelector('.mini-cart'); if (mc) mc.setAttribute('aria-label', `Cart: ${n} item${n === 1 ? '' : 's'}, ${money(cartSubtotal())}`);
  }
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function flyToCart(p, from) {
    if (calm() || !from || !from.width || !document.body.animate) return;
    const goal = [...document.querySelectorAll('.bottom-nav a[href="#/cart"] svg, .tools .bag svg')].map((el) => el.getBoundingClientRect()).find((r) => r.width && r.top >= 0 && r.bottom <= window.innerHeight);
    if (!goal) return;
    const d = document.createElement('div');
    d.className = 'fly'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = productPic(p);
    const x = from.left + from.width / 2 - 28, y = from.top + from.height / 2 - 28;
    d.style.left = x + 'px'; d.style.top = y + 'px';
    document.body.appendChild(d);
    const dx = goal.left + goal.width / 2 - 28 - x, dy = goal.top + goal.height / 2 - 28 - y;
    d.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'translateY(-26px) scale(1)', opacity: 1, offset: 0.25 }, { transform: `translate(${dx}px, ${dy}px) scale(.25)`, opacity: 0.5 }], { duration: 750, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => d.remove();
  }
  /* "Added to cart" card: springs in from the top, away from the buttons, and leaves by itself. */
  function cartPop(p, v, qty) {
    let el = document.getElementById('cart-pop');
    if (!el) { el = document.createElement('div'); el.id = 'cart-pop'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    const unit = unitPrice(p, qty, v);
    el.innerHTML = `<div class="cpop"><span class="cpop-pic">${productPic(p, v.hex)}</span>
      <div class="cpop-txt"><strong><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M7 12.5l3.4 3.4L17 9"/></svg>Added to cart</strong><span>${esc(p.name)}</span><small>${vName(v) ? esc(vName(v)) + ' · ' : ''}${qty > 1 ? qty + ' × ' : ''}${money(unit)}</small></div>
      <a class="cpop-go" href="#/cart">View cart</a><i class="cpop-bar"></i></div>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(cartPop.t);
    cartPop.t = setTimeout(() => el.classList.remove('show'), 3200);
  }

  /* ---------- size and colour picker: used by the product page and the "Select options" sheet ---------- */
  const SEL = { page: null, sheet: null }; // { pid, vid, qty }
  const uniq = (a) => [...new Set(a)];
  const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL'];
  const sizeRank = (z) => { const i = SIZE_ORDER.indexOf(String(z).trim().toUpperCase().replace(/^([2-4])XL$/, (m, d) => 'X'.repeat(+d) + 'L')); return i < 0 ? 50 : i; };
  function optGroups(p, v, ctx) {
    const vs = p.variants;
    const sized = vs.some((x) => x.size), coloured = vs.some((x) => x.color);
    if (!sized && !coloured && vs.length < 2) return '';
    const sp = priceSpan(p); const varied = sp.max > sp.min;
    const pill = (x, on, text, extra) => `<button type="button" class="opt${on ? ' on' : ''}" aria-pressed="${on}" data-action="opt-pick" data-ctx="${ctx}" data-vid="${esc(x.id)}" ${x.stock > 0 ? '' : 'disabled'}>${extra || ''}<span>${esc(text)}</span>${extra === undefined && varied ? `<small>${money(vPrice(p, x))}</small>` : ''}${x.stock > 0 ? '' : '<small>Sold out</small>'}</button>`;
    const group = (label, cur, html) => `<div class="optg" role="group" aria-label="${label}"><p class="optg-h">${label}${cur ? `: <b>${esc(cur)}</b>` : ''}</p><div class="opts-row">${html}</div></div>`;
    if (!sized && !coloured) return group('Option', vName(v), vs.map((x) => pill(x, x === v, x.label)).join(''));
    const best = (list, same) => list.find((x) => x.stock > 0 && same(x)) || list.find((x) => x.stock > 0) || list[0];
    let html = '';
    if (sized) {
      const list = uniq(vs.map((x) => x.size || '')).sort((a, b) => sizeRank(a) - sizeRank(b));
      html += `<div class="optg" role="group" aria-label="Size"><p class="optg-h">Size: <b>${esc(v.size || 'Regular')}</b></p><div class="sizes" style="--n:${list.length}">${list.map((z) => {
        const x = best(vs.filter((y) => (y.size || '') === z), (y) => (y.color || '') === (v.color || '')); const on = (v.size || '') === z;
        return `<button type="button" class="size${on ? ' on' : ''}" aria-pressed="${on}" data-action="opt-pick" data-ctx="${ctx}" data-vid="${esc(x.id)}" ${x.stock > 0 ? '' : 'disabled'}><span class="sz-n">${esc(z || 'Regular')}</span>${x.stock > 0 ? (varied ? `<span class="sz-p">${money(vPrice(p, x))}</span>` : '') : '<span class="sz-p">Sold out</span>'}</button>`;
      }).join('')}</div></div>`;
    }
    if (coloured) { const here = vs.filter((y) => (y.size || '') === (v.size || '')); html += group('Colour', v.color, here.map((x) => pill(x, x === v, x.color || 'Standard', `<i style="background:${esc(x.hex || '#D9C8A9')}"></i>`)).join('')); }
    return html;
  }
  function optBody(ctx) {
    const q = SEL[ctx]; const p = productById(q.pid); const v = variantOf(p, q.vid);
    const price = vPrice(p, v), was = vWas(p, v), out = v.stock <= 0;
    return `<p class="price">${money(price)}${was ? ` <s>${money(was)}</s> <span class="save">Save ${money(was - price)}</span>` : ''}</p>
      <p class="stock-line ${out ? 'out' : v.stock <= 5 ? 'low' : 'ok'}">${out ? 'Out of stock' : v.stock <= 5 ? `Only ${v.stock} left` : 'In stock'}${ST().freeAll ? ' · Free delivery all over Bangladesh' : ''}</p>
      ${optGroups(p, v, ctx)}
      <div class="buy">
        <div class="stepper" role="group" aria-label="Quantity">
          <button type="button" data-action="opt-step" data-ctx="${ctx}" data-d="-1" aria-label="One less">−</button>
          <input type="number" min="1" max="${Math.max(1, Math.min(99, v.stock))}" value="${q.qty}" inputmode="numeric" aria-label="Quantity" data-optqty="${ctx}">
          <button type="button" data-action="opt-step" data-ctx="${ctx}" data-d="1" aria-label="One more">+</button>
        </div>
        <button type="button" class="btn add-btn" data-action="opt-add" data-ctx="${ctx}" ${out ? 'disabled' : ''}>${out ? 'Out of stock' : 'Add to cart'}</button>
        <button type="button" class="btn buy-now" data-action="opt-buy" data-ctx="${ctx}" ${out ? 'disabled' : ''}>Buy now</button>
      </div>`;
  }
  function optDraw(ctx) { const el = document.querySelector(`[data-optbox="${ctx}"]`); if (el && SEL[ctx]) el.innerHTML = optBody(ctx); }
  const optQty = (ctx) => { const q = SEL[ctx]; const v = variantOf(productById(q.pid), q.vid); q.qty = Math.max(1, Math.min(99, Math.max(1, v.stock), parseInt(q.qty, 10) || 1)); return q.qty; };
  let sheetBack = null;
  function openSheet(pid, opener) {
    const p = productById(pid); if (!p || p.hidden) return;
    closeSheet(true);
    visit.event('view_item', { productId: pid });
    SEL.sheet = { pid, vid: buyVariant(p).id, qty: 1 }; sheetBack = opener || null;
    const el = document.createElement('div');
    el.id = 'optsheet'; el.className = 'osheet';
    el.innerHTML = `<div class="osheet-bg" data-action="sheet-close"></div>
      <div class="osheet-card" role="dialog" aria-modal="true" aria-label="Choose options for ${esc(p.name)}" tabindex="-1">
        <button type="button" class="osheet-x" data-action="sheet-close" aria-label="Close">✕</button>
        <a class="osheet-pic" href="#/product/${p.slug}" tabindex="-1" aria-hidden="true">${productPic(p)}</a>
        <div class="osheet-info pdp-info"><h2>${esc(p.name)}</h2><div data-optbox="sheet" class="optbox">${optBody('sheet')}</div>
        <a class="osheet-more" href="#/product/${p.slug}">See full details</a></div>
      </div>`;
    document.body.appendChild(el); document.body.classList.add('has-sheet');
    requestAnimationFrame(() => el.classList.add('show'));
    el.querySelector('.osheet-card').focus({ preventScroll: true });
  }
  function closeSheet(now) {
    const el = document.getElementById('optsheet'); document.body.classList.remove('has-sheet');
    if (!el) return;
    el.removeAttribute('id'); el.classList.remove('show');
    if (now) el.remove(); else { setTimeout(() => el.remove(), 280); if (sheetBack && sheetBack.isConnected) sheetBack.focus({ preventScroll: true }); }
    sheetBack = null;
  }
  function goBuy(pid, vid, qty) {
    const p = productById(pid); const v = p && variantOf(p, vid);
    if (!v || v.stock <= 0) return toast('That option is out of stock.');
    if (qty > v.stock) return toast(`Only ${v.stock} left in stock.`);
    state.buyNow = { key: v.id, productId: p.id, variantId: v.id, qty };
    save(); closeSheet(true);
    location.hash = '#/checkout';
  }

  function cartSubtotal() {
    return state.cart.reduce((a, l) => { const p = productById(l.productId); return a + (p ? unitPrice(p, l.qty, variantOf(p, l.variantId)) * l.qty : 0); }, 0);
  }
  function cartLines() {
    if (onLanding()) return landingLines();
    const source = state.buyNow ? [state.buyNow] : state.cart;
    return source.map((l) => {
      const p = productById(l.productId);
      if (!p || p.hidden) return null;
      const v = variantOf(p, l.variantId);
      const unit = unitPrice(p, l.qty, v);
      return { l, p, v, unit, total: unit * l.qty };
    }).filter(Boolean);
  }

  /* ---------- ad landing pages: one product, offer price, order form on the same page ---------- */
  let lpc = null; // { slug, vid, qty, addons: [productId], started }
  let serverV = 0; // database version; 6 or more checks landing offers on the server
  const landingBySlug = (slug) => (state.landings || []).find((l) => l.slug === slug);
  const onLanding = () => !!(lpc && /^#\/l\//.test(location.hash || ''));
  const lpOffersOk = () => !BE || serverV >= 6;
  function lpUnit(L, p, isMain, v) {
    const base = vPrice(p, v);
    if (!lpOffersOk()) return base;
    const a = isMain ? null : (L.addons || []).find((x) => x.productId === p.id);
    const o = Number(isMain ? L.offerPrice : a && a.price) || 0;
    return o > 0 && o < p.price ? Math.max(Math.round(o), base - (p.price - Math.round(o))) : base; // the same amount off on every size
  }
  function landingLines() {
    const L = landingBySlug(lpc.slug); const p = L && productById(L.productId);
    if (!p) return [];
    const v = variantOf(p, lpc.vid);
    const u = lpUnit(L, p, true, v);
    const out = [{ l: { key: v.id, productId: p.id, variantId: v.id, qty: lpc.qty }, p, v, unit: u, total: u * lpc.qty }];
    (lpc.addons || []).forEach((pid) => {
      const q = productById(pid); const qv = q && buyVariant(q);
      if (!qv || qv.stock <= 0 || q.id === p.id) return;
      const uu = lpUnit(L, q, false, qv);
      out.push({ l: { key: qv.id, productId: q.id, variantId: qv.id, qty: 1 }, p: q, v: qv, unit: uu, total: uu, addon: true });
    });
    return out;
  }
  const lpFree = () => { if (!onLanding() || !lpOffersOk()) return false; const L = landingBySlug(lpc.slug); return !!(L && L.freeDelivery); };

  /* Totals: coupon, shipping, COD fee, gift card and loyalty points.
     Demo loyalty rule: 1 point per ৳100 spent; 2 points redeem ৳1. */
  function computeTotals(o) {
    const lines = cartLines();
    const subtotal = lines.reduce((a, x) => a + x.total, 0);
    const messages = [];
    let discount = 0;
    let freeShip = false;

    const code = String(o.coupon || '').trim().toUpperCase();
    const c = code ? state.coupons.find((x) => x.code === code && x.active) : null;
    if (code && !c) messages.push({ ok: false, text: 'That coupon is not valid.' });
    if (c) {
      if (subtotal < c.min) messages.push({ ok: false, text: `Coupon ${c.code} needs ${money(c.min)} or more in the cart.` });
      else {
        if (c.type === 'percent') discount = Math.round((subtotal * c.value) / 100);
        if (c.type === 'fixed') discount = c.value;
        if (c.type === 'ship') freeShip = true;
        messages.push({ ok: true, text: `Coupon ${c.code} applied.` });
      }
    }
    discount = Math.min(discount, subtotal);
    if (lpFree()) freeShip = true;
    const afterDiscount = subtotal - discount;

    const zones = ST().zones;
    const zone = zones.find((z) => z.zone === o.zone) || zones[0] || { fee: 0 };
    const freeOver = ST().freeOver > 0 && afterDiscount >= ST().freeOver;
    const shipping = o.delivery === 'pickup' || freeShip || freeOver || ST().freeAll ? 0 : Number(zone.fee) || 0;
    const codFee = o.payment === 'cod' ? Number(ST().codFee) || 0 : 0;
    const due1 = afterDiscount + shipping + codFee;

    const gcCode = String(o.giftCode || '').trim().toUpperCase();
    const gc = gcCode ? state.giftCards.find((g) => g.code === gcCode) : null;
    if (gcCode && !gc) messages.push({ ok: false, text: 'Gift card not found.' });
    if (gc && gc.balance <= 0) messages.push({ ok: false, text: 'That gift card has no balance left.' });
    const gcValid = ST().gift.on && gc && gc.balance > 0 ? gc : null;
    const giftUsed = gcValid ? Math.min(gcValid.balance, due1) : 0;
    const due2 = due1 - giftUsed;

    let loyaltyUsed = 0;
    let pointsSpent = 0;
    const L = ST().loyalty;
    if (L.on && o.useLoyalty && state.account.loggedIn) {
      if (state.account.points < L.minRedeem) messages.push({ ok: false, text: `You need at least ${L.minRedeem} points to use them.` });
      else {
        loyaltyUsed = Math.min(Math.floor(state.account.points * L.pointValue), due2);
        pointsSpent = Math.ceil(loyaltyUsed / L.pointValue);
      }
    }
    const total = Math.max(0, due2 - loyaltyUsed);
    return { lines, subtotal, discount, shipping, codFee, giftUsed, loyaltyUsed, pointsSpent, total, messages, gc: gcValid, freeShip, coupon: c || null };
  }

  function summaryHtml(t) {
    const row = (label, val) => `<div class="tot-row"><dt>${label}</dt><dd>${val}</dd></div>`;
    const W = onLanding() ? lpT() : { sub: 'Subtotal', del: 'Delivery', freeShort: 'Free', total: 'Total', codFee: 'Cash on delivery fee' };
    if (onLanding()) return `<dl class="totals">${row(W.sub, money(t.subtotal))}${t.discount ? row('Coupon', '− ' + money(t.discount)) : ''}${row(W.del, t.shipping ? money(t.shipping) : W.freeShort)}${t.codFee ? row(W.codFee, money(t.codFee)) : ''}${row('<strong>' + W.total + '</strong>', '<strong>' + money(t.total) + '</strong>')}</dl>${t.messages.map((m) => `<p class="msg ${m.ok ? 'ok' : 'bad'}">${esc(m.text)}</p>`).join('')}`;
    return `<dl class="totals">
      ${row('Subtotal', money(t.subtotal))}
      ${t.discount ? row('Coupon', '− ' + money(t.discount)) : ''}
      ${row('Delivery', t.shipping ? money(t.shipping) : 'Free')}
      ${t.codFee ? row('Cash on delivery fee', money(t.codFee)) : ''}
      ${t.giftUsed ? row('Gift card', '− ' + money(t.giftUsed)) : ''}
      ${t.loyaltyUsed ? row('Loyalty points', '− ' + money(t.loyaltyUsed)) : ''}
      ${row('<strong>Total</strong>', '<strong>' + money(t.total) + '</strong>')}
    </dl>
    ${t.messages.map((m) => `<p class="msg ${m.ok ? 'ok' : 'bad'}">${esc(m.text)}</p>`).join('')}`;
  }

  function readCheckoutOpts(f) {
    const fd = new FormData(f);
    return {
      coupon: fd.get('coupon') || state.cartCoupon || '',
      giftCode: fd.get('gift') || '',
      useLoyalty: fd.get('loyalty') === 'on',
      zone: fd.get('zone') || (ST().zones[0] || {}).zone,
      delivery: fd.get('delivery') || 'delivery',
      payment: fd.get('payment') || (payOptions()[0] || ['cod'])[0],
    };
  }
  function updateSummary(f) {
    const el = $('#summary');
    const o = readCheckoutOpts(f);
    const gcode = String(o.giftCode || '').trim().toUpperCase();
    if (BE && gcode.length >= 6 && !state.giftCards.some((g) => g.code === gcode) && updateSummary.asked !== gcode) {
      updateSummary.asked = gcode;
      BE.giftBalance(gcode).then((bal) => { if (bal != null) { state.giftCards.push({ code: gcode, balance: bal }); updateSummary(f); } });
    }
    const t = computeTotals(o);
    if (el) el.innerHTML = summaryHtml(t);
    const go = $('#checkout-go');
    if (go && !go.disabled) go.textContent = MANUAL[o.payment] ? `${go.dataset.pay || 'Continue to pay'} ${money(t.total)}` : (go.dataset.label || 'Place order');
    const sb = document.querySelector('.lp-sticky b'); if (sb) sb.textContent = money(t.total);
    const li = document.getElementById('lp-items'); if (li) li.innerHTML = lpItemsHtml(t.lines);
    queueDraft(f, t);
    const nx = document.querySelector('.pay-next'); if (nx) nx.hidden = !MANUAL[o.payment];
  }

  function fieldError(f, k, msg) {
    const el = f.elements[k]; const box = el && el.closest && el.closest('label, .geo-find'); if (!box) return;
    box.classList.add('bad'); el.setAttribute('aria-invalid', 'true');
    const id = 'err-' + k; const m = document.createElement('small'); m.className = 'ferr'; m.id = id; m.textContent = msg;
    el.setAttribute('aria-describedby', id); box.appendChild(m);
  }
  function clearFieldErrors(f, only) {
    (only ? [only] : [...f.querySelectorAll('.bad')]).forEach((b) => { b.classList.remove('bad'); b.querySelectorAll('.ferr').forEach((x) => x.remove()); b.querySelectorAll('[aria-invalid]').forEach((x) => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); }); });
  }
  function goToField(el) {
    if (!el) return;
    const box = el.closest('label, .geo-find') || el;
    el.focus({ preventScroll: true });
    const y = box.getBoundingClientRect().top + window.scrollY - Math.max(110, window.innerHeight * 0.22);
    window.scrollTo({ top: Math.max(0, y), behavior: calm() ? 'auto' : 'smooth' });
    box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
  }
  const orderItem = (x) => { const it = { productId: x.p.id, variantId: x.v.id, name: x.p.name, label: x.v.label, qty: x.l.qty, unit: x.unit }; if (x.v.size) it.size = x.v.size; if (x.v.color) it.color = x.v.color; const im = (x.p.images || [])[0]; if (im && /^https:/.test(im)) it.image = im; return it; };
  /* the same order sent twice (lost connection, double tap) keeps one key, and the server saves it once */
  function onceKey(payload) {
    const sig = JSON.stringify([payload.items, payload.customer, payload.payment, payload.manualPay && payload.manualPay.trxId, payload.total]);
    try { const o = JSON.parse(sessionStorage.getItem('relaxo-once') || 'null'); if (o && o.sig === sig) return o.key; } catch (e) { /* new key */ }
    const r = new Uint8Array(12); crypto.getRandomValues(r); const key = Date.now().toString(36) + [...r].map((n) => (n % 36).toString(36)).join('');
    try { sessionStorage.setItem('relaxo-once', JSON.stringify({ sig, key })); } catch (e) { /* ignore */ }
    return key;
  }
  function placeOrder(f, pay) {
    const fd = new FormData(f);
    const o = readCheckoutOpts(f);
    const lines = cartLines();
    if (!lines.length) return toast('Your cart is empty.');
    const name = String(fd.get('name') || '').trim();
    const phone = String(fd.get('phone') || '').replace(/[\s-]/g, '');
    const email = String(fd.get('email') || '').trim();
    const address = String(fd.get('address') || '').trim();
    const po = String(fd.get('po') || '').trim();
    const errs = [];
    const bad = []; // [field name, message]: shown beside the field itself
    if (!name) bad.push(['name', f.dataset.quick === '1' ? lpT().errName : 'Enter your name.']);
    if (!/^(\+?880|0)1[3-9]\d{8}$/.test(phone)) bad.push(['phone', f.dataset.quick === '1' ? lpT().errPhone : phone ? 'This number is not valid. Use 11 digits, for example 01XXXXXXXXX.' : 'Enter your mobile number.']);
    const division = String(fd.get('division') || ''), district = String(fd.get('district') || ''), upazila = String(fd.get('upazila') || '');
    const quick = f.dataset.quick === '1';
    const union = quick ? '' : String(fd.get('union') || '').slice(0, 60);
    const place = union && !address.toLowerCase().includes(union.toLowerCase()) ? `${address}, ${union}` : address;
    const note = String(fd.get('note') || '').trim().slice(0, 300);
    if (o.delivery === 'delivery' && window.BD_GEO && !quick) {
      if (!division) bad.push([f.elements.geoq ? 'geoq' : 'division', 'Search and choose your union or thana, or pick it from the lists below.']);
      else if (!district) bad.push(['district', 'Choose your district.']);
      else if (!upazila) bad.push(['upazila', 'Choose your upazila or thana.']);
    }
    if (o.delivery === 'delivery' && !address) bad.push(['address', quick ? lpT().errAddr : 'Type your exact address: house, road, village or area.']);
    if (quick && address && address.length < 8) bad.push(['address', lpT().errAddr]);
    if (o.payment === 'po' && !isBusiness()) errs.push('Purchase orders are for approved business accounts.');
    if (o.payment === 'po' && !po) bad.push(['po', 'Enter your PO number.']);
    let manual = null;
    if (MANUAL[o.payment] && pay) {
      if (state.orders.some((x) => x.manualPay && x.manualPay.trxId === pay.trxId && x.manualPay.status !== 'rejected')) return paySheetError('That transaction ID is already used on another order. Check the ID, or contact us.');
      manual = { method: MANUAL[o.payment], to: ST().pay[o.payment].number, sender: pay.sender, trxId: pay.trxId, status: 'pending', at: new Date().toISOString() };
    }
    lines.forEach((x) => { if (x.v.stock < x.l.qty) errs.push(`${x.p.name} (${x.v.label}) has only ${x.v.stock} left.`); });
    const t = computeTotals(o);
    t.messages.filter((m) => !m.ok).forEach((m) => { const k = /gift card/i.test(m.text) ? 'gift' : /coupon/i.test(m.text) ? 'coupon' : ''; if (k && f.elements[k]) bad.push([k, m.text]); else errs.push(m.text); });
    const box = $('#form-errors');
    clearFieldErrors(f);
    if (box) box.innerHTML = '';
    if (bad.length) {
      if (pay) closePaySheet();
      bad.forEach(([k, m]) => fieldError(f, k, m));
      goToField(f.elements[bad[0][0]]);
      return;
    }
    if (errs.length) {
      if (pay) { closePaySheet(); }
      if (box) { box.innerHTML = errs.map((e) => `<p>${esc(e)}</p>`).join(''); box.focus(); }
      return;
    }
    const geo = o.delivery === 'delivery' && !quick ? Object.assign({ division, district, upazila }, union ? { union } : {}) : {};
    const fullAddress = o.delivery === 'delivery' ? (quick ? address : [place, upazila, district, division ? division + ' Division' : ''].filter(Boolean).join(', ')) : '';
    if (!quick) state.lastAddress = o.delivery === 'delivery' ? { division, district, upazila, union, address } : state.lastAddress;
    const extra = { note, source: orderSource(), landing: onLanding() ? lpc.slug : null, fb: fbData(), draftSession: FT().drafts ? draftId() : null };
    if (MANUAL[o.payment] && !pay) return openPaySheet(f, o.payment, t.total, phone);

    if (BE && BE.hasPublic) return placeOrderServer(f, { o, lines, t, name, phone, email, address: fullAddress, geo, manual, extra });
    if ((window.RELAXO_BE && window.RELAXO_BE.offline) || (BE && !BE.hasPublic)) { if (pay) closePaySheet(); if (box) { box.innerHTML = '<p>We cannot reach our server right now. Check your internet and refresh the page, then try again.</p>'; box.focus(); } return; }

    lines.forEach((x) => { x.v.stock -= x.l.qty; });
    if (t.gc) t.gc.balance -= t.giftUsed;
    if (state.account.loggedIn) state.account.points = state.account.points - t.pointsSpent + (ST().loyalty.on ? Math.floor(t.total / 100) * ST().loyalty.earnPer100 : 0);

    const id = 'RB' + (1000 + state.orders.length + 1);
    const payStatus = o.payment === 'cod' ? 'Due on delivery' : o.payment === 'po' ? 'Invoice, Net 30 (demo)' : MANUAL[o.payment] ? 'Awaiting verification' : 'Paid (test)';
    const order = {
      id, createdAt: today(), channel: 'Web',
      customer: Object.assign({ name, phone, email, zone: o.zone, address: o.delivery === 'delivery' ? fullAddress : '' }, geo),
      delivery: o.delivery === 'delivery' ? 'Delivery' : 'Store pickup',
      pickupPoint: o.delivery === 'pickup' ? (fd.get('pickup') || '') : null,
      items: lines.map(orderItem),
      subtotal: t.subtotal, discount: t.discount, shipping: t.shipping, codFee: t.codFee, giftUsed: t.giftUsed,
      loyaltyUsed: t.loyaltyUsed, total: t.total, payment: PAY[o.payment] || o.payment, paymentStatus: payStatus,
      status: 'Placed', timeline: [{ status: 'Placed', at: today() }], poNumber: o.payment === 'po' ? po : null,
      manualPay: manual ? Object.assign(manual, { amount: t.total }) : null,
      note: extra.note, source: extra.source, landing: extra.landing,
    };
    state.orders.unshift(order);
    const dr = (state.drafts || []).find((d) => d.session_id === extra.draftSession); if (dr) Object.assign(dr, { status: 'converted', order_id: id });
    newDraftId();
    if (onLanding()) lpc = null; else if (state.buyNow) state.buyNow = null; else state.cart = [];
    state.cartCoupon = '';
    track('purchase', { orderId: id, value: t.total, ids: order.items.map((x) => x.productId), n: order.items.reduce((a, x) => a + x.qty, 0) });
    queueEmail('order_confirmation', email || phone, `Order ${id} received`);
    fireWebhook('order.created', { orderId: id, total: t.total });
    save();
    if (manual && paySheet) { paySheetResult(order, phone); return; }
    flash = '<p class="notice">Order placed. Pay in cash when your order arrives.</p>';
    location.hash = '#/order/' + id;
    render();
  }

  async function placeOrderServer(f, c) {
    const { o, lines, t, name, phone, email, address, geo, manual, extra } = c;
    const btn = f.querySelector('button[type=submit]');
    const box = $('#form-errors');
    if (btn) { btn.disabled = true; btn.textContent = 'Placing your order…'; }
    const payload = {
      channel: 'Web',
      customer: Object.assign({ name, phone, email, zone: o.zone, address: o.delivery === 'delivery' ? address : '' }, geo || {}),
      delivery: o.delivery === 'delivery' ? 'Delivery' : 'Store pickup',
      pickupPoint: o.delivery === 'pickup' ? (new FormData(f).get('pickup') || '') : null,
      items: lines.map(orderItem),
      payment: PAY[o.payment] || o.payment,
      couponCode: t.coupon ? t.coupon.code : '',
      giftCode: t.gc ? t.gc.code : '',
      total: t.total,
      manualPay: manual ? { method: manual.method, to: manual.to, sender: manual.sender, trxId: manual.trxId } : null,
    };
    if (extra.note) payload.note = extra.note;
    if (extra.source) payload.source = extra.source;
    if (extra.landing && serverV >= 6) payload.landing = extra.landing;
    if (serverV >= 6) { payload.fb = extra.fb; if (extra.draftSession) payload.draftSession = extra.draftSession; }
    try {
      payload.onceKey = onceKey(payload);
      const order = await BE.placeOrder(payload);
      try { sessionStorage.removeItem('relaxo-once'); } catch (e) { /* ignore */ }
      order.customer = payload.customer;
      state.orders = state.orders.filter((x) => x.id !== order.id);
      state.orders.unshift(order);
      lines.forEach((x) => { x.v.stock = Math.max(0, x.v.stock - x.l.qty); });
      if (onLanding()) lpc = null; else if (state.buyNow) state.buyNow = null; else state.cart = [];
      state.cartCoupon = '';
      newDraftId();
      track('purchase', { orderId: order.id, value: order.total, ids: payload.items.map((x) => x.productId), n: payload.items.reduce((a, x) => a + x.qty, 0) });
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
      let acctNote = '';
      try { await BE.customerAfterOrder(order.id, phone); acctNote = ' See it any time in <a href="#/account">My account</a>.'; acct = { data: null, loading: false, error: '' }; }
      catch (e) { /* the order itself is placed; the account can be made later */ }
      if (order.manualPay && paySheet) { paySheet.acctNote = acctNote; paySheetResult(order, phone); return; }
      const paidNow = order.manualPay && order.manualPay.status === 'verified';
      flash = order.manualPay ? `<p class="notice">Order placed. ${paidNow ? `Your ${esc(order.manualPay.method)} payment is confirmed.` : `We are checking your ${esc(order.manualPay.method)} payment (TrxID ${esc(order.manualPay.trxId)}).`}${acctNote}</p>` : `<p class="notice">Order placed. Pay in cash when your order arrives. We will call you to confirm.${acctNote}</p>`;
      location.hash = '#/order/' + order.id;
      render();
    } catch (e) {
      if (btn) { btn.disabled = false; btn.textContent = manual ? `${btn.dataset.pay || 'Continue to pay'} ${money(t.total)}` : (btn.dataset.label || 'Place order'); }
      if (manual && paySheet) return paySheetError(e.message);
      if (box) { box.innerHTML = `<p>${esc(e.message)}</p>`; box.focus(); }
    }
  }

  /* ---------- pay with bKash / Nagad / Rocket: a step-by-step sheet ----------
     1 your number -> 2 Send Money to our number -> 3 type the TrxID -> 4 result.
     The shop's own design in the method's colour; it does not imitate the provider's app. */
  let paySheet = null; let payPoll = null;
  function openPaySheet(f, k, total, phone) {
    paySheet = { f, k, total, to: ST().pay[k].number, type: ST().pay[k].type || 'Personal', sender: phone || '', trx: '', step: 1, err: '', busy: false };
    drawPaySheet();
  }
  function closePaySheet() {
    clearInterval(payPoll);
    const el = document.getElementById('paysheet'); if (el) el.remove();
    document.body.classList.remove('sheet-open');
    paySheet = null;
  }
  function paySheetError(msg) { if (!paySheet) return toast(msg); paySheet.busy = false; paySheet.err = msg; paySheet.step = 3; drawPaySheet(); }
  function paySheetResult(order, phone) {
    if (!paySheet) return;
    paySheet.order = order; paySheet.busy = false; paySheet.step = 4;
    paySheet.paid = order.paymentStatus === 'Paid' || (order.manualPay && order.manualPay.status === 'verified');
    paySheet.waited = BE && BE.track ? 0 : 90;
    drawPaySheet();
    clearInterval(payPoll);
    if (!paySheet.paid && BE && BE.track) {
      payPoll = setInterval(async () => {
        if (!paySheet || !paySheet.order) return clearInterval(payPoll);
        paySheet.waited += 4;
        try {
          const d = await BE.track(order.id, phone);
          if (d && (d.paymentStatus === 'Paid' || (d.manualPay && d.manualPay.status === 'verified'))) {
            const mine = state.orders.find((x) => x.id === order.id);
            if (mine) { mine.paymentStatus = d.paymentStatus; mine.manualPay = d.manualPay; }
            paySheet.paid = true; clearInterval(payPoll);
          }
        } catch (e) { /* keep waiting */ }
        if (paySheet.waited >= 90) clearInterval(payPoll);
        drawPaySheet();
      }, 4000);
    }
  }
  function drawPaySheet() {
    const p = paySheet; if (!p) return;
    const name = MANUAL[p.k];
    const steps = ['Your number', 'Send Money', 'TrxID'];
    const bar = p.step < 4 ? `<ol class="ps-steps">${steps.map((s2, i) => `<li class="${i + 1 < p.step ? 'done' : i + 1 === p.step ? 'on' : ''}"><span>${i + 1 < p.step ? '✓' : i + 1}</span>${s2}</li>`).join('')}</ol>` : '';
    const copyBtn = (v, label) => `<button type="button" class="ps-copy" data-action="ps-copy" data-text="${esc(v)}">${label}</button>`;
    let body = '';
    if (p.step === 1) {
      body = `<form class="ps-body" data-form="ps-number">
        <label>Your ${name} account number<input name="sender" type="tel" inputmode="numeric" autocomplete="tel" required value="${esc(p.sender)}" placeholder="01XXXXXXXXX"></label>
        <p class="ps-hint">The number you will send the money from.</p>
        ${p.err ? `<p class="ps-err">${esc(p.err)}</p>` : ''}
        <button class="ps-main">Next</button>
      </form>`;
    } else if (p.step === 2) {
      body = `<div class="ps-body">
        <p class="ps-lead">Send <strong>${money(p.total)}</strong> to this ${name} number with <strong>Send Money</strong>:</p>
        <div class="ps-field"><span>${name} number (${esc(p.type)})</span><strong class="ps-big">${esc(p.to)}</strong>${copyBtn(p.to, 'Copy number')}</div>
        <div class="ps-field"><span>Amount</span><strong class="ps-big">${money(p.total)}</strong>${copyBtn(String(Math.round(p.total)), 'Copy amount')}</div>
        <ol class="ps-how">
          <li>Open your ${name} app and tap <strong>Send Money</strong>.</li>
          <li>Paste the number and the amount above.</li>
          <li>Confirm with your ${name} PIN in your app.</li>
          <li>Come back here and tap the button below.</li>
        </ol>
        <p class="ps-hint">Never share your PIN or OTP with anyone, including us.</p>
        <button type="button" class="ps-main" data-action="ps-sent">I have sent the money</button>
        <button type="button" class="ps-back" data-action="ps-back">Back</button>
      </div>`;
    } else if (p.step === 3) {
      body = `<form class="ps-body" data-form="ps-trx">
        <label>Transaction ID (TrxID)<input name="trx" required autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(p.trx)}" placeholder="For example 9KJ7H2B3XQ" class="ps-trx"></label>
        <p class="ps-hint">Find it in the ${name} message you just received: "...TrxID <strong>9KJ7H2B3XQ</strong> at..."</p>
        ${p.err ? `<p class="ps-err">${esc(p.err)}</p>` : ''}
        <button class="ps-main" ${p.busy ? 'disabled' : ''}>${p.busy ? 'Checking your payment…' : 'Confirm payment'}</button>
        <button type="button" class="ps-back" data-action="ps-back" ${p.busy ? 'disabled' : ''}>Back</button>
      </form>`;
    } else {
      const o = p.order;
      body = p.paid ? `<div class="ps-body ps-done">
          <div class="ps-tick" aria-hidden="true">✓</div>
          <h3>Payment received</h3>
          <p>We got your ${money(o.total)}. Order <strong>${esc(o.id)}</strong> is confirmed.${p.acctNote || ''}</p>
          <a class="ps-main" href="#/order/${esc(o.id)}" data-action="ps-finish">View my order</a>
          <a class="ps-back" href="#/invoice/${esc(o.id)}" target="_blank" rel="noopener">Download invoice</a>
        </div>` : `<div class="ps-body ps-done">
          ${p.waited < 90 ? '<div class="ps-spin" aria-hidden="true"></div><h3>Checking your payment…</h3><p>This usually takes under a minute. You can keep this page open.</p>'
            : '<div class="ps-tick wait" aria-hidden="true">✓</div><h3>Order received</h3><p>We have your order and TrxID. Your payment will be confirmed soon, and you will see it on your order page.</p>'}
          <p class="small">Order <strong>${esc(o.id)}</strong> · TrxID ${esc(o.manualPay ? o.manualPay.trxId : p.trx)}${p.acctNote || ''}</p>
          <a class="ps-main" href="#/order/${esc(o.id)}" data-action="ps-finish">View my order</a>
        </div>`;
    }
    const html = `<div class="ps-card pay-${p.k}" role="dialog" aria-modal="true" aria-label="Pay with ${name}">
      <div class="ps-head">
        <div><span class="ps-shop">${esc(ST().businessName || 'Relaxo Bean Bag')}</span><strong>Pay with ${payLogo(p.k) ? `<span class="ps-logo"><img src="${esc(payLogo(p.k))}" alt="${name}"></span>` : name}</strong></div>
        <div class="ps-amt">${money(p.total)}</div>
        ${p.step < 4 ? '<button type="button" class="ps-x" data-action="ps-close" aria-label="Close">✕</button>' : ''}
      </div>
      ${bar}${body}
      <p class="ps-safe">Secure order with ${esc(ST().businessName || 'Relaxo Bean Bag')} · Money goes straight to our ${name} number</p>
    </div>`;
    let el = document.getElementById('paysheet');
    if (!el) { el = document.createElement('div'); el.id = 'paysheet'; el.className = 'paysheet'; document.body.appendChild(el); document.body.classList.add('sheet-open'); }
    el.innerHTML = html;
    const first = el.querySelector('input'); if (first && p.step !== 4) setTimeout(() => first.focus(), 50);
  }

  /* ---------- shared layout pieces ---------- */
  const ICON = {
    search: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16.5 16.5 21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    heart: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20s-7-4.4-9-8.6C1.6 8.4 3.4 5 6.8 5c2 0 3.4 1.1 5.2 3 1.8-1.9 3.2-3 5.2-3 3.4 0 5.2 3.4 3.8 6.4C19 15.6 12 20 12 20Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    heartFull: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20s-7-4.4-9-8.6C1.6 8.4 3.4 5 6.8 5c2 0 3.4 1.1 5.2 3 1.8-1.9 3.2-3 5.2-3 3.4 0 5.2 3.4 3.8 6.4C19 15.6 12 20 12 20Z" fill="#D9473A"/></svg>',
    user: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    bag: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    shop: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9h16v11H4zM3 9l2-5h14l2 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 20v-6h4v6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  };

  /* Drawn product art (stands in until real photos arrive). */
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt)));
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('');
  }
  function art(kind, hex, opts) {
    const o = opts || {};
    const wall = o.wall || '#EFE8DA', floor = o.floor || '#D9CCB3';
    const d = shade(hex, -38), l = shade(hex, 34);
    const shapes = {
      classic: `<path d="M60 150 C40 150 34 118 52 96 C64 80 70 56 100 52 C130 56 136 80 148 96 C166 118 160 150 140 150 Z" fill="${hex}"/><path d="M70 104 C86 92 114 92 130 104 C120 116 80 116 70 104Z" fill="${d}" opacity=".55"/><path d="M78 70 C88 60 104 58 112 64" stroke="${l}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>`,
      reading: `<path d="M38 150 C30 128 46 112 70 110 C82 84 120 80 138 100 C162 104 172 128 162 150 Z" fill="${hex}"/><path d="M74 118 C96 108 124 110 142 122" stroke="${d}" stroke-width="7" fill="none" opacity=".5"/><ellipse cx="104" cy="96" rx="22" ry="6" fill="${l}" opacity=".45"/>`,
      gaming: `<path d="M58 150 C44 140 48 112 62 100 L70 50 C74 36 126 36 130 50 L138 100 C152 112 156 140 142 150 Z" fill="${hex}"/><path d="M74 58 C88 50 112 50 126 58 L122 96 C108 104 92 104 78 96Z" fill="${d}" opacity=".45"/><rect x="82" y="112" width="36" height="6" rx="3" fill="${l}" opacity=".6"/>`,
      kids: `<ellipse cx="100" cy="122" rx="46" ry="32" fill="${hex}"/><ellipse cx="100" cy="108" rx="30" ry="14" fill="${d}" opacity=".4"/><circle cx="84" cy="98" r="5" fill="${l}" opacity=".8"/><circle cx="118" cy="104" r="4" fill="${l}" opacity=".8"/>`,
      lounge: `<path d="M34 150 C28 120 44 98 70 96 L74 62 C78 48 116 48 120 62 L124 96 C150 98 166 120 160 150 Z" fill="${hex}"/><ellipse cx="158" cy="146" rx="18" ry="9" fill="${d}"/><path d="M80 70 C92 64 106 64 116 70" stroke="${l}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>`,
      office: `<path d="M56 150 C46 130 54 108 76 104 C80 76 120 76 124 104 C146 108 154 130 144 150 Z" fill="${hex}"/><rect x="78" y="112" width="44" height="22" rx="8" fill="${d}" opacity=".35"/>`,
      cover: `<path d="M48 148 L58 92 C80 80 120 80 142 92 L152 148 Z" fill="${hex}"/><path d="M58 92 C80 104 120 104 142 92" stroke="${d}" stroke-width="5" fill="none"/><path d="M96 98 L96 146" stroke="${l}" stroke-width="3" stroke-dasharray="5 5"/>`,
      refill: `<path d="M64 150 C56 120 60 92 76 74 L124 74 C140 92 144 120 136 150 Z" fill="#F4F1EA" stroke="#C9BFA9" stroke-width="2"/><rect x="74" y="66" width="52" height="12" rx="4" fill="${d}"/><circle cx="92" cy="122" r="5" fill="#D8D2C4"/><circle cx="108" cy="132" r="4" fill="#D8D2C4"/><circle cx="104" cy="112" r="4" fill="#D8D2C4"/>`,
      accessory: `<rect x="62" y="96" width="76" height="54" rx="8" fill="${hex}"/><rect x="62" y="96" width="76" height="14" rx="6" fill="${d}" opacity=".5"/><circle cx="100" cy="124" r="10" fill="${l}" opacity=".6"/>`,
      bundle: `<path d="M30 150 C22 124 38 106 58 104 C68 84 96 82 108 100 C126 104 134 124 128 150 Z" fill="${hex}"/><path d="M118 150 L124 112 C138 104 162 104 174 112 L180 150 Z" fill="${d}"/>`,
    };
    return `<svg class="art" viewBox="0 0 200 170" role="img" aria-label="${esc(o.label || 'Product illustration')}" preserveAspectRatio="xMidYMid slice"><rect width="200" height="170" fill="${wall}"/><rect y="138" width="200" height="32" fill="${floor}"/><ellipse cx="100" cy="150" rx="70" ry="7" fill="#000" opacity=".08"/>${o.plant ? '<path d="M176 138 L176 112" stroke="#5E7B5A" stroke-width="3"/><ellipse cx="170" cy="110" rx="9" ry="5" fill="#6E9068"/><ellipse cx="182" cy="104" rx="9" ry="5" fill="#5E7B5A"/><rect x="168" y="128" width="16" height="12" fill="#B79A6D"/>' : ''}${shapes[kind] || shapes.classic}</svg>`;
  }
  function artFor(p, hex) {
    const model = (p.tags[0] || '').toLowerCase();
    const kind = p.category === 'bean-bags' ? (['classic', 'reading', 'gaming', 'kids', 'lounge', 'office'].includes(model) ? model : 'classic')
      : p.category === 'covers' ? 'cover' : p.category === 'refills' ? 'refill' : p.category === 'bundles' ? 'bundle' : 'accessory';
    return art(kind, hex || (p.variants[0] && p.variants[0].hex) || '#1D2B4F', { label: p.name });
  }

  function header() {
    const count = state.cart.reduce((a, l) => a + l.qty, 0);
    const cats = state.categories;
    return `<header class="head">
      <div class="head-row">
        <button class="icon-btn menu-btn" type="button" data-action="menu" aria-expanded="false" aria-controls="menu"><span class="bars" aria-hidden="true"></span><span>Menu</span></button>
        <a class="brand" href="#/" aria-label="Relaxo Bean Bag home"><img src="logo-wide.png" alt="Relaxo Bean Bag" width="480" height="374"></a>
        <form class="search" data-form="header-search" role="search">
          <label class="sr" for="q-head">Search products</label>
          <input id="q-head" name="q" type="search" placeholder="Search for products">
          <button type="submit" aria-label="Search">${ICON.search}</button>
        </form>
        <div class="tools">
          <a class="hide-sm" href="#/wishlist" aria-label="Saved items: ${state.wishlist.length}">${ICON.heart}<b>${state.wishlist.length}</b></a>
          <a class="hide-sm" href="#/account" aria-label="Account">${ICON.user}</a>
          <a class="bag" href="#/cart" aria-label="Bag: ${count}">${ICON.bag}<b>${count}</b></a>
        </div>
      </div>
    </header>
    ${/^#\/(cart|checkout)/.test(location.hash) ? '' : `<a class="mini-cart" href="#/cart" aria-label="Cart: ${count} item${count === 1 ? '' : 's'}, ${money(cartSubtotal())}">
      <span class="mc-top">${ICON.bag}<span>${count} item${count === 1 ? '' : 's'}</span></span>
      <span class="mc-total">${money(cartSubtotal())}</span>
    </a>`}
    <div id="menu" class="drawer-layer" hidden>
      <div class="drawer-bg" data-action="menu"></div>
      <aside class="drawer" aria-label="Site menu">
        <div class="drawer-top"><button class="link" type="button" data-action="menu">✕ Close</button></div>
        <form class="drawer-search" data-form="header-search" role="search"><label class="sr" for="q-drawer">Search products</label><input id="q-drawer" name="q" type="search" placeholder="Search for products"><button aria-label="Search">${ICON.search}</button></form>
        <nav class="drawer-links" aria-label="Menu">
          <a href="#/">Home</a>
          <a href="#/shop">Shop all products</a>
          <details class="drawer-cats">
            <summary>Categories</summary>
            <div>${cats.map((c) => `<a href="#/shop?cat=${c.slug}">${esc(c.name)}</a>`).join('')}</div>
          </details>
          <a href="#/bundles">Bundles</a>
          ${ST().gift.on ? '<a href="#/gift-cards">Gift cards</a>' : ''}
          ${ST().wholesale.on ? '<a href="#/business">Business and wholesale</a>' : ''}
          <a href="#/track">Track your order</a>
          <a href="#/returns">Returns and exchanges</a>
          <a href="#/contact">Contact us</a>
          <a href="#/wishlist">Saved items</a>
          <a href="#/account">My account</a>
          ${deferredInstall ? '<button class="link" type="button" data-action="install">Install app</button>' : ''}
        </nav>
      </aside>
    </div>`;
  }

  const BUILTIN_LOGOS = { bkash: 'logos/bkash.png', nagad: 'logos/nagad.png', cod: 'logos/cod.png' };
  const payLogo = (k) => (state.site.payLogos || {})[k] || BUILTIN_LOGOS[k] || '';
  function payBadges() {
    const logos = { bkash: payLogo('bkash'), nagad: payLogo('nagad'), rocket: payLogo('rocket'), cod: payLogo('cod') };
    const list = [['bkash', 'bKash'], ['nagad', 'Nagad'], ['rocket', 'Rocket'], ['cod', 'Cash on delivery']].filter(([k]) => ST().pay[k] && ST().pay[k].on && (k === 'cod' || ST().pay[k].number));
    return list.map(([k, l]) => (logos[k] ? `<span class="pay-logo"><img src="${esc(logos[k])}" alt="${l}" loading="lazy"></span>` : `<b class="pay-badge pay-${k}">${l}</b>`)).join('');
  }
  function footer() {
    const st = state.site;
    const tel = (st.phone || '').replace(/[^0-9+]/g, '');
    const wa = (st.whatsapp || '').replace(/[^0-9]/g, '');
    const fi = {
      pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="9.5" r="2.4" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
      phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h3l1.6 4.2-2 1.4a11 11 0 0 0 5.7 5.7l1.4-2 4.2 1.6v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
      mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
      wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.1 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.6.3 2.7 2.7 0 0 0-.9 2c0 1.2.9 2.4 1 2.5.1.2 1.7 2.7 4.2 3.8 1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2l-.5-.3z"/></svg>',
      fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 21.5v-8h2.7l.4-3.2h-3.1V8.3c0-.9.3-1.5 1.6-1.5h1.7V4a22 22 0 0 0-2.5-.1c-2.5 0-4.2 1.5-4.2 4.3v2.2H7.4v3.2h2.7v8z"/></svg>',
    };
    const forma = '<svg class="forma-mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#121A33"/><rect x="21" y="13" width="31" height="31" rx="6" stroke="#F28C28" stroke-width="5" fill="none"/><rect x="11" y="22" width="31" height="31" rx="7" fill="#fff"/><path d="M21.5 30.5h12.5v4h-8.2v3.6h7.4v3.9h-7.4v6.5h-4.3z" fill="#121A33"/></svg>';
    const name = esc(ST().businessName || 'Relaxo Bean Bag');
    return `<div class="ft">
      <div class="ft-main">
        <div class="ft-brand">
          <img src="logo-wide.png" alt="${name}" class="ft-logo" width="480" height="374" loading="lazy">
          <p>${esc(st.about)}</p>
          <div class="ft-social">
            ${wa ? `<a href="https://wa.me/${esc(wa)}" rel="noopener" target="_blank" aria-label="WhatsApp" title="WhatsApp">${fi.wa}</a>` : ''}
            ${st.facebook ? `<a href="${esc(st.facebook)}" rel="noopener" target="_blank" aria-label="Facebook" title="Facebook">${fi.fb}</a>` : ''}
          </div>
        </div>
        <nav class="ft-col" aria-label="Shop">
          <h2>Shop</h2>
          <a href="#/shop">All products</a><a href="#/bundles">Bundles</a>${ST().gift.on ? '<a href="#/gift-cards">Gift cards</a>' : ''}<a href="#/wishlist">Saved items</a>
        </nav>
        <nav class="ft-col" aria-label="Help">
          <h2>Help</h2>
          <a href="#/track">Track order</a><a href="#/policy/shipping">Shipping</a><a href="#/policy/returns">Returns</a><a href="#/contact">Contact us</a>
        </nav>
        <div class="ft-col ft-contact">
          <h2>Get in touch</h2>
          ${st.phone ? `<a href="tel:${esc(tel)}">${fi.phone}<span>${esc(st.phone)}</span></a>` : ''}
          ${st.email ? `<a href="mailto:${esc(st.email)}">${fi.mail}<span>${esc(st.email)}</span></a>` : ''}
          ${st.address ? `<p>${fi.pin}<span>${esc(st.address)}</span></p>` : ''}
        </div>
      </div>
      ${payBadges() ? `<div class="ft-pay"><span>We accept</span><div class="ft-pay-list">${payBadges()}</div></div>` : ''}
      <div class="ft-bottom">
        <div class="ft-legal">
          <span>© ${new Date().getFullYear()} ${name}. All rights reserved.</span>
          <span class="ft-legal-links"><a href="#/policy/privacy">Privacy</a><a href="#/policy/terms">Terms</a></span>
        </div>
        <a class="ft-made" href="https://forma.fehbbcbbq.workers.dev" target="_blank" rel="noopener" aria-label="Website made by Forma">Made by ${forma}<b>Forma</b></a>
      </div>
    </div>`;
  }


  /* Shop photos come through /img/ on our own address (kept by the browser for a year). Photos named
     "….w.webp" or "….w.jpg" also have a small copy "….w-s.webp", which phones get for small boxes. */
  const MEDIA = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/(media|reviews)\//;
  const FIXED = new Set(window.RELAXO_PHOTOS || []); // photos that are fixed files under /p/: free and without a daily limit (tools/photos.mjs)
  const imgUrl = (src) => { if (!ON_SITE || !MEDIA.test(src || '')) return String(src || ''); const p = String(src).replace(/^https:\/\/[^/]+\/storage\/v1\/object\/public\//, ''); return p.startsWith('media/') && FIXED.has(p.slice(6)) ? '/p/' + p.slice(6) : '/img/' + p; };
  const SMALL = /\.w\.(webp|jpg)$/;
  const smallUrl = (src) => imgUrl(SMALL.test(src || '') ? String(src).replace(SMALL, '.w-s.$1') : src);
  const srcset = (src, small, big) => (SMALL.test(src || '') ? ` srcset="${esc(smallUrl(src))} ${small}w, ${esc(imgUrl(src))} ${big}w"` : '');
  const photo = (src, alt, sizes) => `<img class="photo" src="${esc(imgUrl(src))}"${srcset(src, 450, 900)} sizes="${sizes || '(max-width: 760px) 46vw, 290px'}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
  document.addEventListener('error', (e) => { // if a photo fails: first try /img/, then straight from storage
    const t = e.target; if (!t || t.tagName !== 'IMG' || t.dataset.retry || !/^\/(img|p)\//.test(new URL(t.currentSrc || t.src, location.href).pathname)) return;
    const at = new URL(t.src, location.href); if (at.pathname.startsWith('/p/')) { t.removeAttribute('srcset'); t.src = '/img/media/' + at.pathname.slice(3); return; }
    const base = (window.RELAXO_SUPABASE || {}).url; if (!base) return; t.dataset.retry = '1'; const p = new URL(t.src).pathname.replace(/^\/img\//, ''); t.removeAttribute('srcset'); t.src = base + '/storage/v1/object/public/' + p;
  }, true);
  const PDP_SIZES = '(max-width: 760px) 94vw, 600px';
  const productPic = (p, hex, sizes) => (p.images && p.images.length ? photo(p.images[0], p.name, sizes) : artFor(p, hex));
  const catPic = (c, fallbackKind, fallbackHex) => (c.image ? `<img class="photo" src="${esc(smallUrl(c.image))}" alt="" loading="lazy" decoding="async">` : art(fallbackKind, fallbackHex, { label: c.name, plant: true }));

  function card(p) {
    const stock = stockOf(p);
    const out = stock <= 0;
    const wish = state.wishlist.includes(p.id);
    const sp = priceSpan(p); const was = vWas(p, p.variants.find((v) => vPrice(p, v) === sp.min));
    const off = was ? Math.round((1 - sp.min / was) * 100) : 0;
    return `<article class="card">
      <a class="card-img" href="#/product/${p.slug}">
        ${productPic(p)}
        <span class="tags" aria-hidden="true">${off ? `<span class="badge">-${off}%</span>` : ''}${p.bestSeller ? '<span class="hot">HOT</span>' : ''}${out ? '<span class="sold">SOLD OUT</span>' : ''}</span>
      </a>
      <button class="heart" data-action="wish" data-pid="${p.id}" aria-pressed="${wish}" aria-label="${wish ? 'Remove from saved' : 'Save'}">${wish ? ICON.heartFull : ICON.heart}</button>
      <h3><a href="#/product/${p.slug}">${esc(p.name)}</a></h3>
      <p class="price">${sp.max > sp.min ? '<small>From</small> ' : ''}${was ? `<s>${money(was)}</s> ` : ''}<span>${money(sp.min)}</span></p>
      ${out ? `<a class="btn cta ghost" href="#/product/${p.slug}">Read more</a>`
        : `<button class="btn cta" data-action="options" data-pid="${p.id}" aria-haspopup="dialog">Select options</button>`}
    </article>`;
  }

  const grid = (list) => `<div class="grid">${list.map(card).join('')}</div>`;
  const rowItem = (p) => `<div class="row-item">
      <a class="thumb" href="#/product/${p.slug}" aria-label="${esc(p.name)}">${artFor(p)}</a>
      <div><h3><a href="#/product/${p.slug}">${esc(p.name)}</a></h3><p class="meta">${esc(catName(p.category))}</p></div>
      <p class="price">${money(p.price)}${p.compareAt ? `<s>${money(p.compareAt)}</s>` : ''}</p>
      <div class="go"><button class="btn small" data-action="options" data-pid="${p.id}" ${stockOf(p) <= 0 ? 'disabled' : ''}>Select</button></div>
    </div>`;

  const SLIDE_COLORS = { classic: ['#2C3E6B', '#F2A93B', '#3E6B5C'], gaming: ['#3A3D45', '#1D2B4F', '#B5462F'], lounge: ['#1D2B4F', '#E7DCC6', '#3E6B5C'], reading: ['#3E6B5C', '#E7DCC6', '#7A4E3A'], kids: ['#E0A030', '#3E6B5C', '#B5462F'], office: ['#6B7A8F', '#1D2B4F', '#E7DCC6'] };
  function textOn(hex) {
    const n = parseInt(String(hex || '#000000').slice(1), 16);
    const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return lum > 0.6 ? { fg: '#141A2A', ac: '#1D2B4F' } : { fg: '#FBF6F0', ac: '#F2A93B' };
  }
  const HERO_SIZES = '(max-width: 1240px) 100vw, 1240px'; // functions/index.js uses the same text
  let slideTimer = null;
  function startSlider() {
    clearInterval(slideTimer);
    const root = document.querySelector('.slider');
    if (!root) return;
    const slides = [...root.querySelectorAll('.slide')];
    const dots = [...root.querySelectorAll('.dots button')];
    let i = 0;
    const show = (n) => {
      i = (n + slides.length) % slides.length;
      slides.forEach((el, k) => { el.classList.toggle('on', k === i); el.setAttribute('aria-hidden', String(k !== i)); el.inert = k !== i; el.querySelectorAll('a').forEach((x) => { x.tabIndex = k === i ? 0 : -1; }); });
      dots.forEach((el, k) => el.setAttribute('aria-current', String(k === i)));
    };
    // the other posters load after the page is ready, so the first one appears sooner
    const more = () => root.querySelectorAll('.slide-bg[data-src]').forEach((im) => { im.sizes = HERO_SIZES; if (im.dataset.set) im.srcset = im.dataset.set; im.src = im.dataset.src; im.removeAttribute('data-src'); });
    afterLoad(more, 1200);
    root._show = (n) => { more(); show(n); };
    root._get = () => i;
    show(0);
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) slideTimer = setInterval(() => { if (!document.hidden && document.readyState === 'complete') { more(); show(i + 1); } }, 4500);
    let x0 = null;
    root.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { show(i + (dx < 0 ? 1 : -1)); clearInterval(slideTimer); }
    });
  }

  let stripRaf = 0;
  function startStrip() {
    cancelAnimationFrame(stripRaf);
    const box = document.querySelector('.marquee');
    if (!box) return;
    const track = box.querySelector('.marquee-track');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pauseUntil = 0, last = 0, pos = box.scrollLeft, half = 0, wide = 0, seen = true, set = -1;
    const measure = () => { half = track.scrollWidth / 2; wide = box.clientWidth; };
    const hold = (ms) => { pauseUntil = performance.now() + ms; };
    ['pointerdown', 'touchstart', 'wheel'].forEach((ev) => box.addEventListener(ev, () => hold(4000), { passive: true }));
    // moved by finger: carry on from there, and jump back one round when the end comes near
    box.addEventListener('scroll', () => { const x = box.scrollLeft; if (Math.abs(x - set) < 2) return; pos = half && x >= half ? x - half : x; if (pos !== x) { set = pos; box.scrollLeft = pos; } }, { passive: true });
    box.addEventListener('mouseenter', () => hold(1e9));
    box.addEventListener('mouseleave', () => hold(800));
    if (window.ResizeObserver) new ResizeObserver(measure).observe(track);
    if (window.IntersectionObserver) new IntersectionObserver((es) => { seen = es[0].isIntersecting; }).observe(box); // rests while it is off the screen
    const step = (t) => {
      if (!box.isConnected) return;
      if (seen && !reduce && t > pauseUntil && half > wide && !document.hidden) {
        pos += Math.min(64, t - (last || t)) * 0.035;
        if (pos >= half) pos -= half;
        set = pos; box.scrollLeft = pos;
      }
      last = t;
      stripRaf = requestAnimationFrame(step);
    };
    afterLoad(() => { if (!box.isConnected) return; measure(); stripRaf = requestAnimationFrame(step); }, 600);
  }

  /* runs fn once the page has finished loading, plus a short wait */
  function afterLoad(fn, wait) { const go = () => setTimeout(fn, wait || 0); if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true }); }
  let homeTab = '';
  function home() {
    setMeta('Relaxo Bean Bag', 'Bean bags, covers, refills and bundles, delivered across Bangladesh.');
    const tab = homeTab = homeTab || (hashParams().get('tab') === 'popular' ? 'popular' : 'new');
    const best = bestSellers().slice(0, 12);
    const tabList = tab === 'popular' ? popularProducts() : newArrivals();
    const reviews = state.reviews.filter((r) => r.status === 'approved').slice(0, 6);
    const catTiles = [
      ...state.categories.map((c) => ({ c, name: c.name, link: `#/shop?cat=${c.slug}`, kind: { covers: 'cover', refills: 'refill', accessories: 'accessory', bundles: 'bundle' }[c.slug] || 'classic', hex: { covers: '#2C3E6B', refills: '#F2A93B', accessories: '#B5462F', bundles: '#3E6B5C' }[c.slug] || '#1D2B4F' })),
    ];
    const SLIDES = state.site.slides.length ? state.site.slides : DEFAULT_SLIDES;
    const show = state.site.show;
    return `<section class="slider" aria-roledescription="carousel" aria-label="Offers">
      ${SLIDES.map((sl, k) => { const tc = sl.image ? { fg: '#FBF6F0', ac: '#F2A93B' } : textOn(sl.bg); return `<div class="slide${sl.image ? ' has-photo' : ''}" style="--bg:${esc(sl.bg)};--fg:${tc.fg};--ac:${tc.ac}" role="group" aria-roledescription="slide" aria-label="${k + 1} of ${SLIDES.length}">
        ${sl.image ? `<img class="slide-bg" alt="" ${k ? `data-src="${esc(imgUrl(sl.image))}" data-set="${SMALL.test(sl.image) ? esc(`${smallUrl(sl.image)} 900w, ${imgUrl(sl.image)} 1600w`) : ''}"` : `src="${esc(imgUrl(sl.image))}"${srcset(sl.image, 900, 1600)} fetchpriority="high"`} sizes="${HERO_SIZES}">` : ''}
        <div class="slide-copy">
          ${sl.kicker ? `<p class="slide-kicker">${esc(sl.kicker)}</p>` : ''}
          <h2>${esc(sl.title)}</h2>
          <p>${esc(sl.text)}</p>
          ${sl.cta ? `<a class="btn slide-btn" href="${esc(sl.link || '#/shop')}">${esc(sl.cta)}</a>` : ''}
        </div>
        ${sl.image ? '' : `<div class="slide-art">${(SLIDE_COLORS[sl.kind] || SLIDE_COLORS.classic).map((c, j) => `<span class="s${j}">${art(sl.kind || 'classic', c, { wall: 'transparent', floor: 'transparent', label: sl.title })}</span>`).join('')}</div>`}
      </div>`; }).join('')}
      <button class="nav prev" data-action="slide" data-dir="-1" aria-label="Previous slide">‹</button>
      <button class="nav next" data-action="slide" data-dir="1" aria-label="Next slide">›</button>
      <div class="dots">${SLIDES.map((_, k) => `<button data-action="slide-to" data-i="${k}" aria-label="Show slide ${k + 1}"></button>`).join('')}</div>
    </section>

    ${show.categories && catTiles.length ? `<section class="cat-strip" aria-label="Shop by category">
      <div class="sec-head"><h2>Shop by category</h2><a href="#/shop">View all</a></div>
      <div class="marquee" tabindex="-1"><div class="marquee-track">${[0, 1].map((dup) => catTiles.map((c) => `<a href="${c.link}"${dup ? ' aria-hidden="true" tabindex="-1"' : ''}><span class="cat-img">${catPic(c.c, c.kind, c.hex)}</span><strong>${esc(c.name)}</strong></a>`).join('')).join('')}</div></div>
    </section>` : ''}

    ${show.best && best.length ? `<section class="section">
      <div class="sec-head"><h2>Best Selling Products</h2><a href="#/shop?sort=best">View all</a></div>
      <div class="rail">${best.map(card).join('')}</div>
    </section>` : ''}

    ${show.all ? `<section class="section">
      <div class="sec-head centre-head"><h2>All products</h2></div>
      <div class="tabs" role="tablist">
        ${[['new', 'New arrivals'], ['popular', 'Popular products']].map(([k, l]) => `<button type="button" role="tab" id="tab-${k}" data-action="home-tab" data-tab="${k}" aria-controls="home-list" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}
      </div>
      ${tabList.length ? `<div id="home-list" role="tabpanel" aria-labelledby="tab-${tab}">${grid(tabList)}</div>` + '<p class="centre-link"><a class="btn ghost" href="#/shop">See all products</a></p>' : `<p class="empty centre">New products are coming soon. Message us on <a href="https://wa.me/${esc(state.site.whatsapp || '')}">WhatsApp</a> or use Live chat to order now.</p>`}
    </section>` : ''}

    ${show.trust && reviews.length ? `<section class="section trust">
      <div class="sec-head centre-head"><h2>What our customers say</h2></div>
      <div class="rail quotes">${reviews.map((r) => `<figure class="quote"><p class="stars" aria-label="${r.rating} out of 5">${starText(r.rating)}</p><p>${esc(r.text)}</p>${reviewPics(r)}<footer>${esc(r.author)}</footer></figure>`).join('')}</div>
    </section>` : ''}

    ${show.business && ST().wholesale.on ? `<section class="band">
      <div><h2>Buying for a shop or office?</h2><p>Business accounts get ${ST().wholesale.pct}% off when ordering ${ST().wholesale.minQty} or more of an item.</p></div>
      <a class="btn" href="#/business">Apply for business</a>
    </section>` : ''}`;
  }

  function shopView(params) {
    params = params || {};
    const q = (params.q || '').trim();
    const cat = params.cat || '';
    const tag = params.tag || '';
    const sort = params.sort || 'best';
    const page = Math.max(1, parseInt(params.page || '1', 10) || 1);
    const ql = q.toLowerCase();
    let list = shopProducts().filter((p) => (!cat || p.category === cat) && (!tag || p.tags.includes(tag)) && (!ql || (p.name + ' ' + p.tags.join(' ') + ' ' + p.category).toLowerCase().includes(ql)));
    if (sort === 'price-asc') list = list.slice().sort((a, b) => priceSpan(a).min - priceSpan(b).min);
    if (sort === 'price-desc') list = list.slice().sort((a, b) => priceSpan(b).min - priceSpan(a).min);
    if (sort === 'rating') list = list.slice().sort((a, b) => b.rating - a.rating);
    const per = 24;
    const pages = Math.max(1, Math.ceil(list.length / per));
    const cur = Math.min(page, pages);
    const items = list.slice((cur - 1) * per, cur * per);
    const link = (o) => '#/shop?' + qs(Object.assign({ q, cat, tag, sort }, o));
    const roomLabel = tag ? (ROOMS.find((r) => r.tag === tag) || {}).label : '';
    const title = roomLabel || (cat ? catName(cat) : q ? 'Search results' : 'All products');
    setMeta(`${title} | Relaxo`, 'Browse bean bags, covers, refills and bundles.');
    const catLink = (slug) => '#/shop' + (slug || sort !== 'best' ? '?' + qs({ cat: slug, sort: sort === 'best' ? '' : sort }) : '');
    const SORTS = [['best', 'Recommended'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['rating', 'Top rated']];
    return `${crumbs([['#/', 'Home'], [null, title]])}
    <section class="shop-top">
      <form class="shop-bar${q ? ' open' : ''}" data-form="shop-filter" data-q="${esc(q)}" role="search">
        ${tag ? `<input type="hidden" name="tag" value="${esc(tag)}">` : ''}${cat ? `<input type="hidden" name="cat" value="${esc(cat)}">` : ''}
        <h1>${esc(title)}</h1>
        <label class="shop-sort"><span class="sr">Sort products</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14M7 19l-3-3M7 19l3-3M13 7h7M13 12h5M13 17h3"/></svg><select name="sort" data-autosort>${SORTS.map(([v, t]) => `<option value="${v}" ${v === sort ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <span class="shop-find"><label class="sr" for="q-shop">Search products</label><input id="q-shop" name="q" type="search" value="${esc(q)}" placeholder="Search bean bags" enterkeyhint="search"><button type="button" data-action="shop-search" aria-label="Search products" aria-expanded="${q ? 'true' : 'false'}">${ICON.search}</button></span>
      </form>
      <nav class="shop-cats" aria-label="Categories">
        <a href="${catLink('')}" ${!cat && !tag ? 'class="on" aria-current="page"' : ''}><span class="sc-pic sc-all"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg></span><b>All</b></a>
        ${state.categories.map((c) => `<a href="${catLink(c.slug)}" ${c.slug === cat ? 'class="on" aria-current="page"' : ''}><span class="sc-pic">${catPic(c, 'classic', '#1D2B4F')}</span><b>${esc(c.name)}</b></a>`).join('')}
      </nav>
    </section>
    ${items.length ? grid(items) : !shopProducts().length ? '<p class="empty">New products are coming soon. Use Live chat to ask about anything.</p>' : `<p class="empty">No products match${q ? ` “${esc(q)}”` : ''}. Try another word or <a href="#/shop">browse all products</a>.</p>`}
    ${pages > 1 ? `<nav class="pager" aria-label="Pages">${cur > 1 ? `<a href="${link({ page: cur - 1 })}">Previous</a>` : ''}<span>Page ${cur} of ${pages}</span>${cur < pages ? `<a href="${link({ page: cur + 1 })}">Next</a>` : ''}</nav>` : ''}`;
  }

  /* Typed in Admin: "Label: value" lines become a table, other lines a list. */
  function specs(p) {
    const lines = String(p.details || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const mats = String(p.materials || '').split('\n').map((x) => x.trim()).filter(Boolean);
    if (!lines.length && !mats.length) return '';
    const pair = (x) => /^([^:]{1,40}):\s*(.+)$/.exec(x);
    const block = (list) => { const rows = list.filter(pair), rest = list.filter((x) => !pair(x)); return `${rows.length ? `<dl>${rows.map((x) => { const [, k, v] = pair(x); return `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`; }).join('')}</dl>` : ''}${rest.length > 1 ? `<ul>${rest.map((x) => `<li>${esc(x.replace(/^[-•*]\s*/, ''))}</li>`).join('')}</ul>` : rest.map((x) => `<p>${esc(x)}</p>`).join('')}`; };
    return `<div class="specs">${mats.length ? `<section><h2>Materials</h2>${block(mats)}</section>` : ''}${lines.length ? `<section><h2>Product details</h2>${block(lines)}</section>` : ''}</div>`;
  }
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></svg>';
  /* One row for each star: tap a row to rate; the bar shows what share of customers gave it. */
  function ratingRows(reviews) {
    const n = reviews.length; const c = (k) => reviews.filter((r) => Math.round(r.rating) === k).length;
    const raw = [5, 4, 3, 2, 1].map((k) => ({ k, c: c(k), x: n ? (c(k) / n) * 100 : 0 })); raw.forEach((r) => { r.p = Math.floor(r.x); });
    let miss = n ? 100 - raw.reduce((a, r) => a + r.p, 0) : 0; [...raw].sort((a, b) => (b.x - b.p) - (a.x - a.p)).forEach((r) => { if (miss > 0 && r.c) { r.p++; miss--; } }); // the rows always add up to 100%
    return `<fieldset class="rate rate-rows"><legend>Tap a row to give your rating</legend>${raw.map((r) => `<label class="rrow"><input type="radio" name="rating" value="${r.k}"><span class="rr-stars" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= r.k ? 'f' : ''}">${STAR}</i>`).join('')}</span><span class="rr-bar" aria-hidden="true"><i style="width:${r.p}%"></i></span><b>${r.p}%</b><span class="sr">${r.k} star${r.k === 1 ? '' : 's'}, given by ${r.c} customer${r.c === 1 ? '' : 's'}</span></label>`).join('')}<output class="rate-say" hidden></output></fieldset>`;
  }

  /* ---------- review photos: up to 3, made small on the customer's phone, shown after the owner approves ---------- */
  const RV_MAX = 3, RV_PATH = /^[0-9a-z]{12,40}\/[1-3]\.jpg$/;
  const reviewShots = (r) => (Array.isArray(r.photos) ? r.photos : []).filter((x) => typeof x === 'string' && (RV_PATH.test(x) || (!BE && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x)))).slice(0, RV_MAX);
  const shotUrl = (x, small) => (/^data:/.test(x) ? x : imgUrl((window.RELAXO_SUPABASE || {}).url + '/storage/v1/object/public/reviews/' + (small ? x.replace(/\.jpg$/, '-s.jpg') : x)));
  const reviewPics = (r) => { const l = reviewShots(r); return l.length ? `<div class="rv-pics">${l.map((x, i) => `<button type="button" data-action="rv-photo" data-full="${esc(shotUrl(x))}" aria-label="Open photo ${i + 1} from ${esc(r.author)}"><img src="${esc(shotUrl(x, true))}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>` : ''; };
  const canPhoto = () => !BE || serverV >= 10;
  let rvPhotos = [];
  const rvPicker = () => (canPhoto() ? `<div class="rv-add"><span class="rv-lab">Add photos <span class="muted">(optional, up to ${RV_MAX})</span></span><div class="rv-prev"></div></div>` : '');
  function drawRvPhotos(f) {
    const box = f && f.querySelector('.rv-prev'); if (!box) return;
    box.innerHTML = rvPhotos.map((x, i) => `<span class="rv-one"><img src="${x.small}" alt="Your photo ${i + 1}"><button type="button" data-action="rv-drop" data-i="${i}" aria-label="Remove photo ${i + 1}">×</button></span>`).join('')
      + (rvPhotos.length < RV_MAX ? `<label class="rv-plus"><input type="file" accept="image/*" multiple data-rv-files aria-label="Add photos to your review"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z M12 16.4a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg><span>Add</span></label>` : '');
  }
  const shrink = (img, max, q) => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
  async function addRvPhotos(input) {
    const f = input.closest('form'); const files = [...input.files]; let bad = 0;
    if (rvPhotos.length + files.length > RV_MAX) toast(`You can add up to ${RV_MAX} photos.`);
    for (const file of files) {
      if (rvPhotos.length >= RV_MAX) break;
      const u = URL.createObjectURL(file);
      try { const im = new Image(); im.src = u; await im.decode(); let big = shrink(im, 1200, 0.8); if (big.length > 680000) big = shrink(im, 1000, 0.6); rvPhotos.push({ big, small: shrink(im, 240, 0.78) }); } catch (e) { bad++; } finally { URL.revokeObjectURL(u); }
    }
    if (bad) toast('This photo could not be opened. Please use a JPG or PNG photo.');
    drawRvPhotos(f);
  }
  async function sendRvPhotos() {
    if (!rvPhotos.length || !canPhoto()) return [];
    if (!BE) return rvPhotos.map((x) => x.big);
    const a = new Uint8Array(10); crypto.getRandomValues(a); const id = Date.now().toString(36) + [...a].map((n) => (n % 36).toString(36)).join('');
    const out = [];
    for (let i = 0; i < rvPhotos.length; i++) { const n = `${id}/${i + 1}`; await Promise.all([BE.reviewPhoto(n + '.jpg', rvPhotos[i].big), BE.reviewPhoto(n + '-s.jpg', rvPhotos[i].small)]); out.push(n + '.jpg'); }
    return out;
  }
  /* photo viewer */
  let lb = null;
  function openPhotos(list, el) {
    closePhotos(); const d = document.createElement('div'); d.id = 'lightbox'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Review photo');
    d.innerHTML = `<div class="lb-bg" data-action="lb-close"></div><img alt="Customer photo"><button type="button" class="lb-x" data-action="lb-close" aria-label="Close">×</button>${list.length > 1 ? '<button type="button" class="lb-n p" data-action="lb-go" data-d="-1" aria-label="Previous photo">‹</button><button type="button" class="lb-n n" data-action="lb-go" data-d="1" aria-label="Next photo">›</button><span class="lb-c"></span>' : ''}`;
    document.body.appendChild(d); document.body.classList.add('lb-on'); lb = { l: list.map((b) => b.dataset.full), i: 0, from: el }; showPhoto(list.indexOf(el)); d.querySelector('.lb-x').focus();
    let x0 = null; d.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true }); d.addEventListener('touchend', (e) => { if (x0 === null || !lb) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 45) showPhoto(lb.i + (dx < 0 ? 1 : -1)); });
  }
  function showPhoto(i) { const d = document.getElementById('lightbox'); if (!d || !lb) return; lb.i = (i + lb.l.length) % lb.l.length; d.querySelector('img').src = lb.l[lb.i]; const c = d.querySelector('.lb-c'); if (c) c.textContent = `${lb.i + 1} / ${lb.l.length}`; }
  function closePhotos() { const d = document.getElementById('lightbox'); if (d) d.remove(); document.body.classList.remove('lb-on'); if (lb && lb.from && lb.from.isConnected) lb.from.focus(); lb = null; }
  window.addEventListener('hashchange', closePhotos);
  document.addEventListener('keydown', (e) => { if (!lb) return; if (e.key === 'Escape') closePhotos(); else if (e.key === 'ArrowLeft') showPhoto(lb.i - 1); else if (e.key === 'ArrowRight') showPhoto(lb.i + 1); else if (e.key === 'Tab') { const b = [...document.querySelectorAll('#lightbox button')]; const k = b.indexOf(document.activeElement); e.preventDefault(); b[(k + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus(); } });
  document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('[data-rv-files]')) addRvPhotos(e.target); });

  async function sendReview(rv) {
    if (BE) await BE.submit('review', rv); else { state.reviews.push(rv); fireWebhook('review.created', { productId: rv.productId }); save(); }
    rvPhotos = []; const y = window.scrollY; flash = ''; render(); window.scrollTo(0, y);
    const box = document.querySelector('.rv-form form'); if (box) { box.insertAdjacentHTML('afterbegin', '<p class="notice" role="status">Thanks. Your review will show after the owner approves it.</p>'); box.scrollIntoView({ block: 'nearest' }); }
  }

  function productPage(m) {
    const p = productBySlug(decodeURIComponent(m[1]));
    if (!p || p.hidden) return notFound('This product is not available right now.');
    if (!SEL.page || SEL.page.pid !== p.id) SEL.page = { pid: p.id, vid: buyVariant(p).id, qty: 1 };
    track('view_item', { productId: p.id });
    setMeta(`${p.name} | Relaxo`, p.description);
    const reviews = reviewsFor(p.id);
    const stock = stockOf(p);
    const bundleParts = p.bundleItems ? p.bundleItems.map(productById).filter(Boolean) : [];
    const schema = {
      '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description, sku: p.id,
      offers: { '@type': 'Offer', price: p.price, priceCurrency: 'BDT', availability: stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
    };
    return `${crumbs([['#/', 'Home'], ['#/shop?cat=' + p.category, catName(p.category)]], '#/shop?cat=' + p.category)}
    <div class="pdp">
      <div class="pdp-media"><div class="pdp-img">${productPic(p, null, PDP_SIZES)}</div>${p.images && p.images.length > 1 ? `<div class="thumbs">${p.images.map((src, k) => `<button type="button" data-action="pdp-photo" data-src="${esc(src)}" aria-label="Photo ${k + 1}">${photo(src, p.name + ' photo ' + (k + 1), '64px')}</button>`).join('')}</div>` : ''}</div>
      <div class="pdp-info">
        <h1>${esc(p.name)}</h1>
        ${reviews.length ? `<p class="muted small">★ ${(reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1)} · ${reviews.length} review${reviews.length === 1 ? '' : 's'}</p>` : ''}
        <div class="optbox" data-optbox="page">${optBody('page')}</div>
        ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
        ${specs(p)}
        ${bundleParts.length ? `<p class="small"><strong>Includes:</strong></p><ul class="plain">${bundleParts.map((x) => `<li><a href="#/product/${x.slug}">${esc(x.name)}</a></li>`).join('')}</ul>` : ''}
        ${payBadges() ? `<div class="pdp-pay"><span>Pay with</span>${payBadges()}</div>` : ''}
        ${isBusiness() ? `<p class="small muted">Business pricing: ${ST().wholesale.pct}% off from ${ST().wholesale.minQty} units.</p>` : ''}
        <div class="row-actions">
          <button class="link" data-action="wish" data-pid="${p.id}">${state.wishlist.includes(p.id) ? 'Saved to wishlist' : 'Save to wishlist'}</button>
          <label class="chk"><input type="checkbox" data-action="compare" data-pid="${p.id}" ${state.compare.includes(p.id) ? 'checked' : ''}> Compare</label>
        </div>
      </div>
    </div>
    <section class="section reviews">
      <div class="rv-form">
        <h2>Reviews</h2>
        ${reviews.length ? `<p class="rv-avg"><b>${(reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1)}</b> out of 5 <span class="muted">from ${reviews.length} review${reviews.length === 1 ? '' : 's'}</span></p>` : '<p class="rv-avg muted">No reviews yet. Be the first to rate this bean bag.</p>'}
        <form class="stack" data-form="review" data-pid="${p.id}">
          ${ratingRows(reviews)}
          <label>Your name <input name="author" required autocomplete="name"></label>
          <label>Your review <textarea name="text" rows="3" required></textarea></label>
          ${rvPicker()}
          <button class="btn">Submit review</button>
          <p class="small muted">Reviews appear after the owner approves them.</p>
        </form>
      </div>
      ${reviews.length ? `<div class="rv-list">${reviews.map((r) => `<article class="review"><p class="stars" aria-label="${r.rating} out of 5">${starText(r.rating)}</p><p>${esc(r.text)}</p>${reviewPics(r)}<p class="small muted">${esc(r.author)} · ${esc(r.at)}</p></article>`).join('')}</div>` : ''}
    </section>
    <script type="application/ld+json">${JSON.stringify(schema)}<\/script>`;
  }

  /* Breadcrumbs as tappable chips, with a back button */
  const ICO_HOME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7v9h-5.5v-5.5h-5V20H4z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>';
  const ICO_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function crumbs(items, back) {
    return `<nav class="crumbs" aria-label="Breadcrumb">
      <a class="crumb-back" href="${esc(back || '#/')}" aria-label="Back">${ICO_BACK}</a>
      <ol>${items.map(([href, label], i) => `<li>${href ? `<a class="crumb" href="${esc(href)}">${i === 0 ? ICO_HOME : ''}<span>${esc(label)}</span></a>` : `<span class="crumb on" aria-current="page">${esc(label)}</span>`}</li>`).join('')}</ol>
    </nav>`;
  }

  function cartEmpty() {
    return `<section class="empty-state"><h1>Your cart is empty</h1><p>Add a bean bag or cover to start. <a href="#/shop">Browse the shop</a>.</p></section>`;
  }

  function cartPage() {
    setMeta('Cart | Relaxo', 'Review your cart.');
    const lines = cartLines();
    if (!lines.length) return cartEmpty();
    const t = computeTotals({ coupon: state.cartCoupon, zone: (ST().zones[0] || {}).zone, delivery: 'delivery', payment: 'cod' });
    const count = lines.reduce((a, x) => a + x.l.qty, 0);
    const fo = Number(ST().freeOver) || 0;
    const after = t.subtotal - t.discount;
    const freeBar = ST().freeAll ? `<div class="free-bar done"><p>🎉 <strong>Free delivery</strong> all over Bangladesh</p></div>`
      : fo > 0 ? `<div class="free-bar${after >= fo ? ' done' : ''}"><p>${after >= fo ? '🎉 You get <strong>free delivery</strong>' : `Add <strong>${money(fo - after)}</strong> more for <strong>free delivery</strong>`}</p><span><i style="width:${Math.min(100, Math.round((after / fo) * 100))}%"></i></span></div>` : '';
    const zone0 = ST().zones[0];
    return `<div class="cart-head"><h1>Your cart</h1><span class="cart-count">${count} item${count === 1 ? '' : 's'}</span></div>
    ${freeBar}
    <div class="cart-layout">
      <ul class="cart-items">${lines.map((x) => {
        const max = x.v.stock;
        return `<li class="citem">
          <a class="citem-pic" href="#/product/${x.p.slug}">${productPic(x.p, x.v.hex)}</a>
          <div class="citem-body">
            <div class="citem-top">
              <a class="citem-name" href="#/product/${x.p.slug}">${esc(x.p.name)}</a>
              <button class="citem-del" data-action="remove" data-key="${x.v.id}" aria-label="Remove ${esc(x.p.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            </div>
            <p class="citem-meta">${x.v.label !== 'Standard' ? `<span class="citem-var">${x.v.hex ? `<i style="background:${esc(x.v.hex)}"></i>` : ''}${esc(x.v.label)}</span>` : ''}${x.unit < vPrice(x.p, x.v) ? '<span class="citem-tag">Business price</span>' : ''}${max <= 5 ? `<span class="citem-low">Only ${max} left</span>` : ''}</p>
            <div class="citem-bottom">
              <div class="cqty" role="group" aria-label="Quantity"><button data-action="qty" data-key="${x.v.id}" data-d="-1" aria-label="One less">−</button><span>${x.l.qty}</span><button data-action="qty" data-key="${x.v.id}" data-d="1" aria-label="One more" ${x.l.qty >= max ? 'disabled' : ''}>+</button></div>
              <div class="citem-price"><strong>${money(x.total)}</strong>${x.l.qty > 1 ? `<small>${money(x.unit)} each</small>` : vWas(x.p, x.v) ? `<small><s>${money(vWas(x.p, x.v))}</s></small>` : ''}</div>
            </div>
          </div>
        </li>`; }).join('')}</ul>
      <aside class="summary cart-sum">
        <h2>Order summary</h2>
        <details class="coupon-box" ${state.cartCoupon ? 'open' : ''}><summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V6h18v3a3 3 0 0 0 0 6v3H3v-3a3 3 0 0 0 0-6Z M14 6v12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="0" stroke-linejoin="round"/></svg>Have a coupon code?</summary>
          <form class="coupon-form" data-form="cart-coupon"><label class="sr" for="cpn">Coupon code</label><input id="cpn" name="coupon" value="${esc(state.cartCoupon)}" autocomplete="off" placeholder="Enter code"><button class="btn small">Apply</button></form>
        </details>
        ${summaryHtml(t)}
        <p class="small muted cart-est">${ST().freeAll ? '' : zone0 ? `Delivery shown for ${esc(zone0.zone)}. Your area is chosen at checkout.` : ''}</p>
        <a class="btn cart-go" href="#/checkout">Checkout · ${money(t.total)}</a>
        <a class="cart-more" href="#/shop">← Continue shopping</a>
        <ul class="cart-trust"><li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3z M14 10h4l3 3v3h-7z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="7" cy="17.5" r="1.6" fill="currentColor"/><circle cx="17" cy="17.5" r="1.6" fill="currentColor"/></svg>Cash on delivery</li><li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v6c0 4.4 3.2 8 7.5 9 4.3-1 7.5-4.6 7.5-9V6z M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>Check, then pay</li><li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 1 3 6.2M4 19v-5h5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>Easy exchange</li></ul>
      </aside>
    </div>
    <div class="cart-sticky"><span><small>Total</small><b>${money(t.total)}</b></span><a class="btn" href="#/checkout">Checkout</a></div>`;
  }

  /* Division -> district -> upazila pickers (data in bd-geo.js) */
  const GEO = () => window.BD_GEO || {};
  function geoDistricts(div, sel) {
    const d = GEO()[div];
    return `<option value="">Choose district</option>${d ? Object.keys(d.d).map((k) => `<option value="${esc(k)}" ${sel === k ? 'selected' : ''}>${esc(k)} · ${esc(d.d[k].bn)}</option>`).join('') : ''}`;
  }
  function geoUpazilas(div, dist, sel) {
    const d = GEO()[div] && GEO()[div].d[dist];
    if (!d) return '<option value="">Choose upazila or thana</option>';
    const opt = (v, label) => `<option value="${esc(v)}" ${sel === v ? 'selected' : ''}>${esc(label)}</option>`;
    return '<option value="">Choose upazila or thana</option>'
      + (d.city ? `<optgroup label="${esc(dist)} city (thana)">${d.city.map((t) => opt(t, t)).join('')}</optgroup>` : '')
      + `<optgroup label="Upazilas">${d.up.map(([en, bn]) => opt(en, `${en} · ${bn}`)).join('')}</optgroup>`;
  }
  /* Area search: type a district, upazila, thana or a well-known area, in English or Bangla. */
  const GEO_AKA = { // other spellings and names people use
    Chattogram: 'chittagong ctg', Barishal: 'barisal', Cumilla: 'comilla', Jashore: 'jessore', Bogura: 'bogra', "Cox's Bazar": 'coxsbazar cox bazar', Brahmanbaria: 'b baria', Chapainababganj: 'chapainawabganj nawabganj chapai', Jhenaidah: 'jhenidah', Netrakona: 'netrokona', Moulvibazar: 'maulvibazar', Khagrachhari: 'khagrachari', Lakshmipur: 'laxmipur', Narayanganj: 'narayangonj', Munshiganj: 'bikrampur',
  };
  // Bangla names for the city thanas, so people can search in Bangla too.
  const THANA_BN = { Adabor: 'আদাবর', Badda: 'বাড্ডা', Banani: 'বনানী', Bangshal: 'বংশাল', Bhashantek: 'ভাষানটেক', 'Bimanbandar (Airport)': 'বিমানবন্দর', Cantonment: 'ক্যান্টনমেন্ট', Chawkbazar: 'চকবাজার', Dakshinkhan: 'দক্ষিণখান', 'Darus Salam': 'দারুস সালাম', Demra: 'ডেমরা', Dhanmondi: 'ধানমন্ডি', Gendaria: 'গেন্ডারিয়া', Gulshan: 'গুলশান', Hatirjheel: 'হাতিরঝিল', Hazaribagh: 'হাজারীবাগ', Jatrabari: 'যাত্রাবাড়ী', Kadamtali: 'কদমতলী', Kafrul: 'কাফরুল', Kalabagan: 'কলাবাগান', Kamrangirchar: 'কামরাঙ্গীরচর', Khilgaon: 'খিলগাঁও', Khilkhet: 'খিলক্ষেত', Kotwali: 'কোতোয়ালী', Lalbagh: 'লালবাগ', Mirpur: 'মিরপুর', Mohammadpur: 'মোহাম্মদপুর', Motijheel: 'মতিঝিল', Mugda: 'মুগদা', 'New Market': 'নিউ মার্কেট', Pallabi: 'পল্লবী', Paltan: 'পল্টন', Ramna: 'রমনা', Rampura: 'রামপুরা', Rupnagar: 'রূপনগর', Sabujbagh: 'সবুজবাগ', 'Shah Ali': 'শাহ আলী', Shahbagh: 'শাহবাগ', Shahjahanpur: 'শাহজাহানপুর', 'Sher-e-Bangla Nagar': 'শেরেবাংলা নগর', Shyampur: 'শ্যামপুর', Sutrapur: 'সূত্রাপুর', Tejgaon: 'তেজগাঁও', 'Tejgaon Industrial Area': 'তেজগাঁও শিল্পাঞ্চল', Turag: 'তুরাগ', 'Uttara East': 'উত্তরা পূর্ব', 'Uttara West': 'উত্তরা পশ্চিম', Uttarkhan: 'উত্তরখান', Vatara: 'ভাটারা', Wari: 'ওয়ারী', 'Akbar Shah': 'আকবর শাহ', Bakalia: 'বাকলিয়া', Bandar: 'বন্দর', Bayazid: 'বায়েজিদ', Chandgaon: 'চান্দগাঁও', 'Double Mooring': 'ডবলমুরিং', EPZ: 'ইপিজেড', Halishahar: 'হালিশহর', Karnaphuli: 'কর্ণফুলী', Khulshi: 'খুলশী', Pahartali: 'পাহাড়তলী', Panchlaish: 'পাঁচলাইশ', Patenga: 'পতেঙ্গা', Sadarghat: 'সদরঘাট', 'Khulna Sadar': 'খুলনা সদর', Sonadanga: 'সোনাডাঙ্গা', Khalishpur: 'খালিশপুর', Daulatpur: 'দৌলতপুর', 'Khan Jahan Ali': 'খানজাহান আলী', Labanchara: 'লবণচরা', Harintana: 'হরিণটানা', Aranghata: 'আড়ংঘাটা', Boalia: 'বোয়ালিয়া', Rajpara: 'রাজপাড়া', Motihar: 'মতিহার', 'Shah Makhdum': 'শাহ মখদুম' };
  let geoList = null; let geoHasAreas = false;
  const geoFold = (t) => String(t || '').normalize('NFC').toLowerCase().replace(/\u09af\u09bc/g, 'য়').replace(/ণ/g, 'ন').replace(/ী/g, 'ি').replace(/ূ/g, 'ু').replace(/[শষ]/g, 'স').replace(/য(?!\u09bc)/g, 'জ').replace(/[ড়ঢ়]|[ডঢ]\u09bc/g, 'র').replace(/[ঁ\u09bc]/g, '').replace(/[^a-z0-9\u0980-\u09ff]+/g, '').replace(/ph/g, 'f').replace(/([bcdgjkpst])h/g, '$1').replace(/ee|ii|y/g, 'i').replace(/oo|ou|u/g, 'o').replace(/aa/g, 'a').replace(/w|v/g, 'b').replace(/z/g, 'j').replace(/(.)\1+/g, '$1');
  /* Unions and local areas (bd-areas.js, about 5,200 places) load the first time someone uses the search. */
  let areasLoading = null;
  function loadAreas() {
    if (window.BD_AREAS) return Promise.resolve();
    if (!areasLoading) areasLoading = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = '/bd-areas.js?v=43'; sc.onload = res; sc.onerror = () => { areasLoading = null; sc.remove(); rej(new Error('areas')); }; document.head.appendChild(sc); });
    return areasLoading;
  }
  function geoIndex() {
    if (geoList && geoHasAreas === !!window.BD_AREAS) return geoList;
    geoHasAreas = !!window.BD_AREAS;
    geoList = [];
    const key = (k) => [String(k).toLowerCase(), geoFold(k)];
    Object.keys(GEO()).forEach((div) => Object.keys(GEO()[div].d).forEach((dist) => {
      const d = GEO()[div].d[dist]; const aka = GEO_AKA[dist] || ''; const farD = geoFold(dist + aka) + '|' + geoFold(d.bn);
      const put = (up, ubn, kind, area, abn) => geoList.push({ div, dist, up, ubn: ubn || '', area: area || '', bn: (area ? abn : up ? ubn : d.bn) || '', kind, show: area || up || dist, dbn: d.bn,
        keys: [area || up || dist, area ? abn : up ? ubn : d.bn].concat(up ? [] : aka.split(' ')).filter(Boolean).map(key), upk: up ? [up, ubn].filter(Boolean).map(key) : [], far: farD + '|' + geoFold(up) + '|' + geoFold(ubn) });
      const inside = (up, ubn) => String((window.BD_AREAS || {})[dist + '|' + up] || '').split(';').filter(Boolean).forEach((x) => {
        const k = x[0] === '*' ? 'Area' : x[0] === '+' ? 'Post' : 'Union'; const [en, bn] = (k === 'Union' ? x : x.slice(1)).split('='); put(up, ubn, k, en, bn);
      });
      put('', '', 'District');
      (d.city || []).forEach((t) => { put(t, THANA_BN[t] || '', 'Thana'); inside(t, THANA_BN[t] || ''); });
      d.up.forEach(([en, bn]) => { put(en, bn, 'Upazila'); inside(en, bn); });
    }));
    return geoList;
  }
  const KIND_UP = { District: 3, Thana: 2.5, Upazila: 2.5, Area: 1.5, Union: 1, Post: 0 };
  function geoSearch(q) {
    const raw = String(q || '').trim().toLowerCase().replace(/\s+/g, ' '); const words = raw.split(/[\s,]+/).filter(Boolean).map(geoFold).filter(Boolean); const fq = geoFold(raw);
    if (!fq) return [];
    const one = (keys) => { let b = 0; keys.forEach(([k, f]) => { b = Math.max(b, k === raw ? 100 : k.startsWith(raw) ? 90 : f === fq ? 85 : f.startsWith(fq) ? 75 : raw.length > 1 && k.includes(' ' + raw) ? 65 : fq.length > 2 && f.includes(fq) ? 55 : 0); }); return b; };
    const score = (r) => {
      let best = one(r.keys);
      if (!best && words.length > 1 && words.every((w) => r.far.includes(w) || r.keys.some(([, f]) => f.includes(w))) && r.keys.some(([, f]) => words.some((w) => w.length > 1 && f.startsWith(w)))) best = 70; // "zinzira keraniganj"
      if (!best && raw.length > 2) { // places inside a matching upazila, then upazilas inside a matching district
        if (r.area && r.upk.some(([k, f]) => k.startsWith(raw) || f.startsWith(fq))) best = 34;
        else if (r.up && !r.area && (r.dist.toLowerCase().startsWith(raw) || r.dbn.startsWith(raw) || r.far.startsWith(fq))) best = 30;
      }
      return best && best + KIND_UP[r.kind];
    };
    let hits = geoIndex().map((r) => [score(r), r]).filter((x) => x[0]);
    if (!hits.length && fq.length > 3) { // small spelling mistakes
      const near = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; };
      const lim = fq.length > 7 ? 2 : 1;
      hits = geoIndex().map((r) => { const d = Math.min(...r.keys.map(([, f]) => (Math.abs(f.length - fq.length) > 12 ? 9 : Math.min(near(fq, f), near(fq, f.slice(0, fq.length)))))); return [d <= lim ? 20 - 4 * d + KIND_UP[r.kind] : 0, r]; }).filter((x) => x[0]);
    }
    return hits.sort((a, b) => b[0] - a[0] || a[1].show.localeCompare(b[1].show)).slice(0, 40).map((x) => x[1]);
  }
  const geoLabel = (a) => [a.union, a.upazila, a.district].filter(Boolean).join(', ');
  const geoFinder = (a) => (window.BD_GEO ? `<div class="geo-find"><input type="hidden" name="union" value="${esc((a && a.union) || '')}"><label for="geoq">Search your area <span class="geo-br">(Union or Thana)</span></label>
      <span class="geo-in">${ICON.search}<input id="geoq" name="geoq" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(a && a.upazila ? geoLabel(a) : '')}" placeholder="Union or thana name" role="combobox" aria-expanded="false" aria-controls="geo-list" aria-autocomplete="list"></span>
      <ul id="geo-list" class="geo-list" role="listbox" aria-label="Matching areas" hidden></ul></div>` : '');
  function geoShow(f, q) {
    const ul = f.querySelector('.geo-list'); const inp = f.elements.geoq; if (!ul) return;
    const hits = geoSearch(q); const typed = !!String(q || '').trim();
    ul.hidden = !typed; inp.setAttribute('aria-expanded', String(typed)); inp.removeAttribute('aria-activedescendant');
    ul.innerHTML = hits.map((r, i) => `<li id="geo-o${i}" role="option" aria-selected="false" data-action="geo-pick" data-v="${esc([r.div, r.dist, r.up, r.area].join('|'))}"><b>${esc(r.show)}${r.bn ? ` <i>${esc(r.bn)}</i>` : ''}</b><small>${r.kind === 'District' ? 'Whole district, then choose the upazila' : `${r.area ? esc(r.up) + ', ' : ''}${esc(r.dist)}${r.div === r.dist ? '' : ', ' + esc(r.div)}`}</small></li>`).join('') || (typed ? `<li class="geo-none">${window.BD_AREAS || !areasLoading ? 'Not found. Search by union or thana name.' : 'Searching…'}</li>` : '');
    ul.scrollTop = 0;
  }
  function geoPick(f, [div, dist, up, area]) {
    const e = f.elements; if (!e.division) return;
    e.division.value = div;
    e.district.innerHTML = geoDistricts(div, dist); e.district.disabled = false; e.district.value = dist;
    e.upazila.innerHTML = geoUpazilas(div, dist, up); e.upazila.disabled = false; e.upazila.value = up || '';
    ['geoq', 'division', 'district', 'upazila'].forEach((k) => { const b = e[k] && e[k].closest('.bad'); if (b) clearFieldErrors(f, b); });
    if (e.geoq) { e.union.value = area || ''; geoShow(f, ''); e.geoq.value = geoLabel({ union: area, upazila: up, district: dist }); }
    geoZone(f);
    if (f.dataset.form === 'checkout') updateSummary(f);
    const next = up ? e.address : e.upazila; if (next) next.focus({ preventScroll: true });
  }
  function geoZone(f) {
    const z = zoneAuto(f.elements.district.value);
    const pick = f.querySelector('.zone-pick');
    if (z && f.elements.zone) f.elements.zone.value = z;
    if (pick) pick.hidden = zonesMappable();
    const note = f.querySelector('.zone-note'); if (note) note.innerHTML = zoneNote(f.elements.district.value);
  }
  // Pick the delivery area from the district when the admin's area names allow it (Inside / Outside Dhaka).
  const zonesMappable = () => { const zs = ST().zones; return zs.length === 1 || (zs.some((z) => /inside|dhaka city/i.test(z.zone) && !/outside/i.test(z.zone)) && zs.some((z) => /outside/i.test(z.zone))); };
  function zoneAuto(dist) {
    const zs = ST().zones;
    const inside = zs.find((z) => /inside|dhaka city/i.test(z.zone) && !/outside/i.test(z.zone));
    const outside = zs.find((z) => /outside/i.test(z.zone));
    if (!inside || !outside) return zs.length === 1 ? zs[0].zone : '';
    if (!dist) return '';
    return dist === 'Dhaka' ? inside.zone : outside.zone;
  }
  function zoneNote(dist) {
    const z = zoneAuto(dist) && ST().zones.find((x) => x.zone === zoneAuto(dist));
    return z ? `Delivery: <strong>${esc(z.zone)}</strong>${z.eta ? ', ' + esc(z.eta) : ''} · ${ST().freeAll || !Number(z.fee) ? 'Free' : money(z.fee)}` : '';
  }

  function checkoutPage() {
    const lines = cartLines();
    if (!lines.length) return cartEmpty();
    track('begin_checkout', { items: lines.reduce((a, x) => a + x.l.qty, 0), value: lines.reduce((a, x) => a + x.total, 0) });
    setMeta('Checkout | Relaxo', 'Checkout with cash on delivery or test-mode payments.');
    const acc = state.account;
    const cust = BE && BE.customer();
    const la = state.lastAddress || (cust && cust.address && cust.address.district ? cust.address : {});
    const firstPay = (payOptions()[0] || ['cod'])[0];
    const t = computeTotals({ coupon: state.cartCoupon, zone: (ST().zones[0] || {}).zone, delivery: 'delivery', payment: firstPay });
    return `<h1>Checkout</h1>
    ${state.buyNow ? '<div class="notice">Buy now: only this item is in this order. Your bag is unchanged.</div>' : ''}
    <div class="checkout">
      <form class="stack" id="checkout-form" data-form="checkout" novalidate>
        <fieldset><legend>Contact</legend>
          ${BE && BE.customer() ? `<p class="signed-in">Signed in as <strong>${esc(BE.customer().name || BE.customer().phone)}</strong>. This order will show in <a href="#/account">My account</a>.</p>` : ''}
          <label>Full name <input name="name" required autocomplete="name" value="${esc((BE && BE.customer() && BE.customer().name) || acc.name)}"></label>
          <label>Mobile number <input name="phone" type="tel" required autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc((BE && BE.customer() && BE.customer().phone) || '')}"></label>
          ${BE && !BE.customer() ? `<p class="acct-line"><span class="acct-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.5 18.5h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span><span><strong>Your mobile number is your account.</strong> No password needed. See your orders any time in My account.</span></p>` : ''}
          <label>Email (optional) <input name="email" type="email" autocomplete="email" value="${esc((cust && cust.email) || acc.email)}"></label>
        </fieldset>
        <fieldset><legend>Delivery</legend>
          ${ST().pickup ? '<label class="radio"><input type="radio" name="delivery" value="delivery" checked> Home delivery</label><label class="radio"><input type="radio" name="delivery" value="pickup"> Store pickup (free)</label>' : '<input type="hidden" name="delivery" value="delivery">'}
          ${geoFinder(la)}
          <div class="addr-grid">
            <label>Division <select name="division" data-geo="division" autocomplete="address-level1"><option value="">Choose division</option>${window.BD_GEO ? Object.keys(window.BD_GEO).map((d) => `<option value="${esc(d)}" ${la.division === d ? 'selected' : ''}>${esc(d)} · ${esc(window.BD_GEO[d].bn)}</option>`).join('') : ''}</select></label>
            <label>District <select name="district" data-geo="district" autocomplete="address-level2" ${la.division ? '' : 'disabled'}>${geoDistricts(la.division, la.district)}</select></label>
            <label>Upazila / Thana <select name="upazila" data-geo="upazila" autocomplete="address-level3" ${la.district ? '' : 'disabled'}>${geoUpazilas(la.division, la.district, la.upazila)}</select></label>
          </div>
          <label class="zone-pick" ${zonesMappable() ? 'hidden' : ''}>Delivery area <select name="zone">${ST().zones.map((z) => `<option value="${esc(z.zone)}" ${zoneAuto(la.district) === z.zone ? 'selected' : ''}>${esc(z.zone)}: ${ST().freeAll ? 'Free' : money(z.fee)}${z.eta ? ', ' + esc(z.eta) : ''}</option>`).join('')}</select></label>
          <p class="small zone-note">${zoneNote(la.district)}</p>
          ${ST().freeAll ? '<p class="small free-note">Free delivery all over Bangladesh.</p>' : ST().freeOver > 0 ? `<p class="small muted">Free delivery on orders of ${money(ST().freeOver)} or more.</p>` : ''}
          <label>Exact delivery address <textarea name="address" rows="2" autocomplete="street-address" placeholder="House, road, village or area, nearby landmark">${esc(la.address || '')}</textarea></label>
          ${ST().pickup ? `<label>Pickup point <select name="pickup">${state.pickupPoints.map((p) => `<option value="${p.id}">${esc(p.name)}, ${esc(p.address)}</option>`).join('')}</select></label>` : ''}
        </fieldset>
        <fieldset><legend>Payment</legend>
          <div class="pay-opts">${payOptions().map(([k, l]) => `<label class="radio pay-opt pay-${k}"><input type="radio" name="payment" value="${k}" ${k === firstPay ? 'checked' : ''}><span class="pay-name">${payLogo(k) ? `<img class="pay-opt-logo" src="${esc(payLogo(k))}" alt="${esc(l)}">${k === 'cod' ? `<span class="pay-cod-text">${esc(l)}</span>` : ''}` : esc(l)}</span><span class="pay-sub">${k === 'cod' ? 'Pay when it arrives' : 'Send Money'}</span></label>`).join('')}</div>
          <p class="small muted pay-next" ${MANUAL[firstPay] ? '' : 'hidden'}>You will pay on the next screen: send the money, then type the TrxID. It takes about a minute.</p>
          ${isBusiness() ? '<label class="radio"><input type="radio" name="payment" value="po"> Purchase order (business)</label><label>PO number <input name="po" autocomplete="off"></label>' : ''}
        </fieldset>
        <fieldset><legend>Discounts</legend>
          <label>Coupon <input name="coupon" value="${esc(state.cartCoupon)}" autocomplete="off"></label>
          ${ST().gift.on ? '<label>Gift card code <input name="gift" autocomplete="off" placeholder="GC-XXXX-XXXX"></label>' : ''}
          ${ST().loyalty.on && acc.loggedIn && !BE ? `<label class="chk"><input type="checkbox" name="loyalty"> Use loyalty points (you have ${acc.points}, worth ${money(Math.floor(acc.points * ST().loyalty.pointValue))})</label>` : ''}
        </fieldset>
        <div id="form-errors" class="errors" role="alert" tabindex="-1"></div>
        <button class="btn" type="submit" id="checkout-go">${MANUAL[firstPay] ? `Continue to pay ${money(t.total)}` : 'Place order'}</button>
      </form>
      <aside class="summary"><h2>Order summary</h2>
        <ul class="sum-items">${lines.map((x) => `<li><span class="sum-pic">${productPic(x.p)}<b>${x.l.qty}</b></span><span class="sum-name">${esc(x.p.name)}${x.v.label !== 'Standard' ? `<small>${esc(x.v.label)}</small>` : ''}</span><span class="sum-price">${money(x.total)}</span></li>`).join('')}</ul>
        <div id="summary">${summaryHtml(t)}</div></aside>
    </div>`;
  }

  /* Order progress: a bar that fills up to the current step, with a marker riding on it. */
  const STEP_TEXT = {
    Placed: 'We have your order and will call you to confirm it.',
    Confirmed: 'Your order is confirmed. We are getting it ready.',
    Packed: 'Your order is packed and will be handed to the courier soon.',
    Shipped: 'Your order is on the way. Keep your phone on for the rider.',
    Delivered: 'Delivered. Enjoy your new bean bag!',
    Cancelled: 'This order was cancelled. Call us if this is a mistake.',
  };
  const STEP_ICON = {
    Placed: '<path d="M7 4h10v16H7z M9.5 8h5M9.5 11.5h5M9.5 15h3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    Confirmed: '<path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    Packed: '<path d="M3.5 8 12 4l8.5 4v8L12 20l-8.5-4z M3.5 8 12 12l8.5-4M12 12v8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    Shipped: '<path d="M2.5 6.5h11v9h-11z M13.5 9.5h4l3 3v3h-7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7" cy="17" r="1.8" fill="currentColor"/><circle cx="17" cy="17" r="1.8" fill="currentColor"/>',
    Delivered: '<path d="M4 11 12 4l8 7v9H4z M9.5 20v-5.5h5V20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  };
  function timelineHtml(o) {
    const steps = R.STEPS;
    const cancelled = o.status === 'Cancelled';
    const idx = Math.max(0, steps.indexOf(o.status));
    const pct = cancelled ? 0 : Math.round((idx / (steps.length - 1)) * 100);
    const when = (st) => { const hit = (o.timeline || []).find((t) => t.status === st); return hit ? String(hit.at).slice(5, 10).split('-').reverse().join('/') : ''; };
    return `<div class="track ${cancelled ? 'is-cancelled' : ''}" style="--p:${pct}%">
      <p class="track-now"><strong>${esc(o.status)}</strong><span>${esc(STEP_TEXT[o.status] || '')}</span></p>
      <div class="track-bar" aria-hidden="true"><span class="track-fill"></span><span class="track-dot"><svg viewBox="0 0 24 24">${STEP_ICON[cancelled ? 'Placed' : steps[idx]] || ''}</svg></span></div>
      <ol class="track-steps" aria-label="Order progress">${steps.map((st, i) => `<li class="${!cancelled && i < idx ? 'done' : !cancelled && i === idx ? 'on' : ''}"><span class="ts-dot"></span><b>${st}</b><small>${when(st) || '&nbsp;'}</small></li>`).join('')}</ol>
    </div>`;
  }

  /* Everything about one ordered item: photo, size and colour, even if the product changed later. */
  function itemInfo(it) {
    const p = productById(it.productId); const v = p && p.variants.find((x) => x.id === it.variantId);
    const size = it.size || (v && v.size) || '', color = it.color || (v && v.color) || '';
    const label = size || color ? '' : it.label && it.label !== 'Standard' ? it.label : '';
    const img = (p && p.images && p.images[0]) || (/^https:\/\/[a-z0-9]+\.supabase\.co\//.test(it.image || '') ? it.image : '');
    return { p, v, size, color, label, hex: (v && v.hex) || '', pic: img ? photo(img, it.name) : p ? productPic(p) : '' };
  }
  const itemOpts = (it) => { const x = itemInfo(it); return [x.size && `Size: ${x.size}`, x.color && `Colour: ${x.color}`, x.label].filter(Boolean).map(esc).join(' · '); };

  function orderDetail(o) {
    const row = (l, v) => `<div class="tot-row"><dt>${l}</dt><dd>${v}</dd></div>`;
    const mp = o.manualPay;
    return `<p>Placed ${esc(o.createdAt)} · ${esc(o.delivery)}${o.pickupPoint ? ' at ' + esc(o.pickupPoint) : ''} · Payment: ${esc(o.payment)} (${esc(o.paymentStatus)})</p>
      ${mp ? `<p class="notice ${mp.status === 'rejected' ? 'bad' : ''}">${mp.status === 'pending' ? `We are checking your ${esc(mp.method)} payment of ${money(mp.amount)} (TrxID ${esc(mp.trxId)}).` : mp.status === 'verified' ? `Payment verified: ${esc(mp.method)} ${money(mp.amount)}, TrxID ${esc(mp.trxId)}.` : `We could not find your ${esc(mp.method)} payment (TrxID ${esc(mp.trxId)}). ${esc(mp.reason || '')} Please call ${esc(state.site.phone)}.`}</p>` : ''}
      ${o.courier ? `<p class="small">Courier: ${esc(o.courier.name)} · Tracking code <strong>${esc(o.courier.tracking)}</strong></p>` : ''}
      <table class="cart-table"><thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Total</th></tr></thead><tbody>
      ${o.items.map((i) => `<tr><td><span class="od-item"><span class="od-pic">${itemInfo(i).pic}</span><span>${esc(i.name)}${itemOpts(i) ? `<small class="muted">${itemOpts(i)}</small>` : ''}</span></span></td><td>${i.qty}</td><td>${money(i.unit * i.qty)}</td></tr>`).join('')}
      </tbody></table>
      <dl class="totals">${row('Subtotal', money(o.subtotal))}${o.discount ? row('Coupon', '− ' + money(o.discount)) : ''}${row('Delivery', o.shipping ? money(o.shipping) : 'Free')}${o.codFee ? row('COD fee', money(o.codFee)) : ''}${o.giftUsed ? row('Gift card', '− ' + money(o.giftUsed)) : ''}${o.loyaltyUsed ? row('Loyalty', '− ' + money(o.loyaltyUsed)) : ''}${row('<strong>Total</strong>', '<strong>' + money(o.total) + '</strong>')}</dl>`;
  }

  function orderPage(m) {
    const id = decodeURIComponent(m[1]);
    const o = state.orders.find((x) => x.id === id);
    if (!o) return notFound('We could not find that order.');
    setMeta(`Order ${o.id} | Relaxo`, 'Order confirmation and status.');
    return `<section class="confirm"><h1>Order ${esc(o.id)}</h1>
      <p class="muted">Keep this number to track your order any time.</p>
      <div class="track-card">${timelineHtml(o)}</div>
      ${orderDetail(o)}
    </section>`;
  }

  /* Taka in words, the Bangladeshi way (lakh, crore). */
  function takaWords(n) {
    n = Math.round(Number(n) || 0); if (!n) return 'Zero';
    const A = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const B = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const two = (x) => (x < 20 ? A[x] : B[Math.floor(x / 10)] + (x % 10 ? '-' + A[x % 10] : ''));
    const out = []; const take = (div, name) => { const k = Math.floor(n / div); if (k) { out.push((k > 99 ? takaWords(k) : two(k)) + ' ' + name); n %= div; } };
    take(1e7, 'Crore'); take(1e5, 'Lakh'); take(1000, 'Thousand'); take(100, 'Hundred'); if (n) out.push(two(n));
    return out.join(' ');
  }
  const niceDate = (d) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00'); return isNaN(x) ? String(d || '') : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };
  let sessionChecked = !BE;
  function invoicePage(m) {
    const o = state.orders.find((x) => x.id === decodeURIComponent(m[1]));
    if (!o) return sessionChecked ? notFound('We could not find that order.') : '<p class="loading">Loading the invoice…</p>';
    const shop = ST().businessName || 'Relaxo Bean Bag', c = o.customer || {}, mp = o.manualPay, site = state.site;
    setMeta(`Invoice ${o.id} - ${shop}`, 'Invoice');
    const cancelled = o.status === 'Cancelled';
    const paid = /^paid/i.test(o.paymentStatus || '') || (mp && mp.status === 'verified') || (o.status === 'Delivered' && /cash/i.test(o.payment || ''));
    const st = cancelled ? ['bad', 'Cancelled'] : paid ? ['ok', 'Paid'] : mp && mp.status === 'pending' ? ['wait', 'Payment being checked'] : mp && mp.status === 'rejected' ? ['bad', 'Payment not found'] : ['wait', 'Unpaid'];
    const cod = !paid && !cancelled && /cash on delivery/i.test(o.payment || '');
    const row = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
    const ret = ST().returns || {};
    const retDays = Number(ret.days) || (/within (\d+) day/.exec(ret.policy || '') || [])[1];
    return `<div class="inv-tools no-print"><button class="btn" type="button" onclick="window.print()">Print or save as PDF</button><p class="small muted">For a PDF, choose “Save as PDF” as the printer.</p></div>
    <article class="inv">
      <header class="inv-top">
        <img src="logo-full.png" alt="${esc(shop)}" width="918" height="716">
        <div><h1>Invoice</h1><p>No. <b>${esc(o.id)}</b></p><p class="inv-st ${st[0]}">${esc(st[1])}</p></div>
      </header>
      <section class="inv-meta">
        <div><h2>From</h2><p><b>${esc(shop)}</b><br>${esc(site.address)}<br>${esc(site.phone)}<br>${esc(site.email)}</p></div>
        <div><h2>Bill and deliver to</h2><p><b>${esc(c.name || 'Customer')}</b><br>${c.address ? esc(c.address) : esc(o.delivery || '')}${c.phone ? `<br>${esc(c.phone)}` : ''}${c.email ? `<br>${esc(c.email)}` : ''}</p></div>
        <dl>${row('Order date', esc(niceDate(o.createdAt)))}${row('Payment', esc(o.payment || ''))}${mp && mp.trxId ? row('TrxID', esc(mp.trxId)) : ''}${row('Delivery', o.pickupPoint ? 'Store pickup' : esc(c.zone || o.delivery || ''))}${o.courier && o.courier.tracking ? row('Courier', `${esc(o.courier.name || 'Steadfast')}<br>${esc(o.courier.tracking)}`) : ''}${o.poNumber ? row('PO number', esc(o.poNumber)) : ''}</dl>
      </section>
      <table class="inv-items"><thead><tr><th scope="col">Item</th><th scope="col">Price</th><th scope="col">Qty</th><th scope="col">Amount</th></tr></thead><tbody>
        ${(o.items || []).map((it) => `<tr><td><span class="inv-it"><span class="inv-pic">${itemInfo(it).pic}</span><span><b>${esc(it.name)}</b>${itemOpts(it) ? `<small>${itemOpts(it)}</small>` : ''}</span></span></td><td>${money(it.unit)}</td><td>${it.qty}</td><td>${money(it.unit * it.qty)}</td></tr>`).join('')}
      </tbody></table>
      <section class="inv-sum">
        <div class="inv-words"><h2>Total in words</h2><p>${takaWords(o.total)} Taka Only</p>${o.note ? `<h2>Customer note</h2><p>${esc(o.note)}</p>` : ''}</div>
        <dl>${row('Subtotal', money(o.subtotal))}${o.discount ? row(`Discount${o.couponCode ? ' (' + esc(o.couponCode) + ')' : ''}`, '− ' + money(o.discount)) : ''}${row('Delivery', o.shipping ? money(o.shipping) : 'Free')}${o.codFee ? row('Cash on delivery fee', money(o.codFee)) : ''}${o.giftUsed ? row('Gift card', '− ' + money(o.giftUsed)) : ''}${o.loyaltyUsed ? row('Loyalty points', '− ' + money(o.loyaltyUsed)) : ''}<div class="inv-total"><dt>${cod ? 'Cash to collect' : paid ? 'Total paid' : 'Total'}</dt><dd>${money(o.total)}</dd></div></dl>
      </section>
      <footer class="inv-foot">
        <div><h2>Returns</h2><p>Please check your parcel in front of the rider.${retDays ? ` Returns and exchanges within ${esc(retDays)} day${String(retDays) === '1' ? '' : 's'} of delivery, unused and in the original packaging.` : ''}</p></div>
        <div class="inv-sign"><span></span><p>For ${esc(shop)}</p></div>
      </footer>
      <p class="inv-thanks">Thank you for choosing ${esc(shop)}. Questions? Call or WhatsApp ${esc(site.phone)}.</p>
    </article>`;
  }

  function trackPage() {
    setMeta('Track your order | Relaxo', 'See where your order is with your order number and mobile number.');
    const hp = hashParams();
    const id = (hp.get('id') || '').trim().toUpperCase();
    const phone = (hp.get('phone') || '').trim();
    let result = '';
    if (id) {
      const o = state.orders.find((x) => x.id === id);
      if (!o) result = '<div class="track-card"><p class="notice bad">No order matches that number and mobile. Check them and try again, or contact us.</p></div>';
      else if (phone && o.customer && o.customer.phone && !String(o.customer.phone).endsWith(phone.slice(-4))) result = '<div class="track-card"><p class="notice bad">The mobile number does not match this order.</p></div>';
      else result = `<div class="track-card">
        <div class="tc-head"><div><span class="muted small">Order</span><h2>${esc(o.id)}</h2></div><div class="tc-total"><span class="muted small">Total</span><strong>${money(o.total)}</strong></div></div>
        ${timelineHtml(o)}
        <div class="tc-meta">
          <p><span>Placed</span>${esc(o.createdAt)}</p>
          <p><span>Payment</span>${esc(o.payment)} · ${esc(o.paymentStatus)}</p>
          ${o.courier ? `<p><span>Courier</span>${esc(o.courier.name)} · tracking <strong>${esc(o.courier.tracking)}</strong></p>` : ''}
        </div>
        ${o.items ? `<ul class="tc-items">${o.items.map((it) => `<li><span>${esc(it.name)}</span><b>× ${it.qty}</b></li>`).join('')}</ul>` : ''}
      </div>`;
    }
    return `<section class="track-page">
      <h1>Track your order</h1>
      <p class="muted">Type your order number (for example RB1001) and the mobile number you ordered with.</p>
      <form class="track-form" data-form="track">
        <label>Order number <input name="id" value="${esc(id)}" required placeholder="RB1001" autocomplete="off" autocapitalize="characters"></label>
        <label>Mobile number <input name="phone" type="tel" inputmode="numeric" value="${esc(phone)}" required placeholder="01XXXXXXXXX"></label>
        <button class="btn">Track order</button>
      </form>
      ${result}
      ${BE ? `<p class="small muted track-alt">Have an account? <a href="#/account">Sign in</a> to see all your orders.</p>` : ''}
    </section>`;
  }

  function returnsPage() {
    setMeta('Returns and exchanges | Relaxo', 'Request a return or exchange.');
    const r = ST().returns;
    if (!r.on) return `<h1>Returns and exchanges</h1><div class="policy-text">${esc(r.policy).split('\n\n').map((x) => `<p>${x}</p>`).join('')}</div><p>Questions? Call <a href="tel:${esc(state.site.phone)}">${esc(state.site.phone)}</a>.</p>`;
    return `<h1>Returns and exchanges</h1>
      <p class="muted">Requests are accepted within ${r.days} day${r.days == 1 ? '' : 's'} of delivery. <a href="#/policy/returns">Read the full policy</a>.</p>
      <form class="stack" data-form="return">
        <label>Order number <input name="orderId" required placeholder="RB1001" autocomplete="off"></label>
        <label>Item <input name="item" placeholder="Item name from your order"></label>
        <label>Request type <select name="type"><option>Return</option><option>Exchange</option></select></label>
        <label>Reason <textarea name="reason" rows="3" required></textarea></label>
        <button class="btn small">Send request</button>
      </form>
      ${state.returns.length ? '<h2 class="section">Your requests</h2>' : ''}
      ${state.returns.length ? `<table class="cart-table"><thead><tr><th scope="col">Request</th><th scope="col">Order</th><th scope="col">Type</th><th scope="col">Status</th></tr></thead><tbody>${state.returns.map((r) => `<tr><td>${r.id}</td><td>${esc(r.orderId)}</td><td>${esc(r.type)}</td><td>${esc(r.status)}</td></tr>`).join('')}</tbody></table>` : ''}`;
  }

  function wishlistPage() {
    setMeta('Wishlist | Relaxo', 'Your saved items.');
    const items = state.wishlist.map(productById).filter((p) => p && !p.hidden);
    return `<h1>Wishlist</h1>${items.length ? grid(items) : '<p class="empty">Nothing saved yet. Use “Save” on any product.</p>'}`;
  }

  function comparePage() {
    setMeta('Compare | Relaxo', 'Compare up to three products.');
    const items = state.compare.map(productById).filter((p) => p && !p.hidden);
    if (items.length < 2) return `<h1>Compare</h1><p class="empty">Choose at least two products on the <a href="#/shop">shop</a> page, up to three.</p>`;
    const rows = [
      ['Price', (p) => { const x = priceSpan(p); return money(x.min) + (x.max > x.min ? ' – ' + money(x.max) : ''); }],
      ['Rating', (p) => (p.reviewCount ? p.rating.toFixed(1) : 'New')],
      ['Category', (p) => catName(p.category)],
      ['Options', (p) => p.variants.map((v) => v.label).join(', ')],
      ['Stock', (p) => stockOf(p)],
    ];
    return `<h1>Compare</h1>
      <div class="table-scroll"><table class="compare"><thead><tr><th scope="col">&nbsp;</th>${items.map((p) => `<th scope="col"><a href="#/product/${p.slug}">${esc(p.name)}</a><br><button class="link small" data-action="compare" data-pid="${p.id}">Remove</button></th>`).join('')}</tr></thead>
      <tbody>${rows.map(([label, fn]) => `<tr><th scope="row">${label}</th>${items.map((p) => `<td>${esc(fn(p))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  let acct = { data: null, loading: false, error: '' };
  let loginBy = 'order';
  function loadAccount() {
    if (acct.loading) return;
    acct.loading = true;
    BE.customerOrders().then((d) => { acct = { data: d, loading: false, error: '' }; })
      .catch((e) => { acct = { data: null, loading: false, error: e.message }; })
      .then(() => { if ((location.hash || '').indexOf('#/account') === 0) render(); });
  }
  const statusClass = (st) => ({ Delivered: 'ok', Shipped: 'go', Packed: 'go', Confirmed: 'go', Cancelled: 'bad' }[st] || 'wait');
  function customerAccount() {
    setMeta('My account | Relaxo', 'Your orders and account.');
    const c = BE.customer();
    const wa = (state.site.whatsapp || '').replace(/[^0-9]/g, '');
    if (!c) {
      return `<div class="acct-wrap">
        <div class="auth-card">
          <img src="logo-wide.png" alt="${esc(ST().businessName || 'Relaxo Bean Bag')}" class="auth-logo" width="480" height="374">
          <h1>My account</h1>
          <p class="muted">Your mobile number is your account. Sign in with one of your order numbers, or with your password if you added one.</p>
          <div class="seg" role="tablist"><button type="button" role="tab" class="${loginBy === 'order' ? 'on' : ''}" data-action="login-by" data-by="order">Order number</button><button type="button" role="tab" class="${loginBy === 'pw' ? 'on' : ''}" data-action="login-by" data-by="pw">Password</button></div>
          <form class="stack" data-form="cust-login" data-by="${loginBy}">
            <label>Mobile number <input name="phone" type="tel" inputmode="numeric" required autocomplete="tel" placeholder="01XXXXXXXXX"></label>
            ${loginBy === 'pw' ? `<label>Password <span class="pw-wrap"><input name="password" type="password" required autocomplete="current-password"><button type="button" class="pw-eye" data-action="pw-toggle" aria-label="Show password">Show</button></span></label>`
              : '<label>Order number <input name="order" required autocomplete="off" autocapitalize="characters" placeholder="For example RB1004"></label>'}
            <div id="login-err" class="errors" role="alert"></div>
            <button class="btn">${loginBy === 'pw' ? 'Sign in' : 'Show my orders'}</button>
          </form>
          <p class="small auth-forgot">Lost your order number? It is in your order message. Or ${wa ? `<a href="https://wa.me/${esc(wa)}?text=${encodeURIComponent('Hi, I need my Relaxo order number.')}" target="_blank" rel="noopener">message us on WhatsApp</a>` : '<a href="#/contact">contact us</a>'}.</p>
        </div>
        <div class="auth-new">
          <strong>New here?</strong>
          <p>Your account is made automatically with your mobile number when you place your first order. No sign-up or password.</p>
          <ul class="auth-perks"><li>See every order and where it is</li><li>Faster checkout next time</li><li>Easy returns and help</li></ul>
          <a class="btn ghost small" href="#/shop">Start shopping</a>
        </div>
        <div class="hub">
          <a href="#/track"><strong>Track an order</strong><span>With your order number</span></a>
          <a href="#/wishlist"><strong>Saved items</strong><span>${state.wishlist.length} saved</span></a>
        </div>
      </div>`;
    }
    if (!acct.data && !acct.error) { loadAccount(); return '<div class="acct-wrap"><h1>My account</h1><p class="loading">Loading your orders…</p></div>'; }
    if (acct.error) { const msg = acct.error; acct.error = ''; return `<div class="acct-wrap"><h1>My account</h1><p class="notice bad">${esc(msg)}</p><p><a href="#/account">Try again</a></p></div>`; }
    const d = acct.data;
    const tab = hashParams().get('tab') === 'profile' ? 'profile' : 'orders';
    const ad = d.address || {};
    const since = d.since ? new Date(d.since).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '';
    const pwField = (name, ac, ph) => `<span class="pw-wrap"><input name="${name}" type="password" ${name === 'old' ? '' : 'minlength="6"'} required autocomplete="${ac}" placeholder="${ph}"><button type="button" class="pw-eye" data-action="pw-toggle" aria-label="Show password">Show</button></span>`;
    const ordersHtml = d.orders.length ? `<div class="my-orders">${d.orders.map((o) => `<article class="my-order">
        <div class="mo-top"><strong>${esc(o.id)}</strong><span class="chip-st ${statusClass(o.status)}">${esc(o.status)}</span></div>
        <p class="small muted">${esc(o.createdAt)} · ${esc(o.payment)} · ${esc(o.paymentStatus)}</p>
        <p>${(o.items || []).map((it) => `${esc(it.name)} × ${it.qty}`).join('<br>')}</p>
        <div class="mo-foot"><strong>${money(o.total)}</strong>${o.courier && o.courier.tracking ? `<span class="small">Courier tracking: ${esc(o.courier.tracking)}</span>` : ''}</div>
        ${timelineHtml(o)}
      </article>`).join('')}</div>` : '<p class="empty">No orders yet. <a href="#/shop">Start shopping</a>.</p>';
    const profileHtml = `<form class="stack prof-card" data-form="cust-profile">
        <h2>Your details</h2>
        <label>Full name <input name="name" required autocomplete="name" value="${esc(d.name || '')}"></label>
        <label>Mobile number <input value="${esc(d.phone)}" disabled><small class="muted">This is your account ID and cannot be changed.</small></label>
        <label>Email (optional) <input name="email" type="email" autocomplete="email" value="${esc(d.email || '')}" placeholder="For order emails"></label>
        <h3>Delivery address</h3>
        ${geoFinder(ad)}
        <div class="addr-grid">
          <label>Division <select name="division" data-geo="division"><option value="">Choose division</option>${Object.keys(GEO()).map((k) => `<option value="${esc(k)}" ${ad.division === k ? 'selected' : ''}>${esc(k)} · ${esc(GEO()[k].bn)}</option>`).join('')}</select></label>
          <label>District <select name="district" data-geo="district" ${ad.division ? '' : 'disabled'}>${geoDistricts(ad.division, ad.district)}</select></label>
          <label>Upazila / Thana <select name="upazila" data-geo="upazila" ${ad.district ? '' : 'disabled'}>${geoUpazilas(ad.division, ad.district, ad.upazila)}</select></label>
        </div>
        <label>Exact address <textarea name="address" rows="2" placeholder="House, road, village or area, nearby landmark">${esc(ad.address || '')}</textarea></label>
        <p class="small muted">Saved here, it fills in at checkout so you do not have to type it again.</p>
        <button class="btn">Save my details</button>
      </form>
      <div class="prof-card">
        <h2>Password <span class="chip-st ${d.hasPassword ? 'ok' : 'wait'}">${d.hasPassword ? 'On' : 'Off'}</span></h2>
        ${d.hasPassword ? `<p class="small muted">You can sign in with your number and password, or with an order number.</p>
          <form class="stack" data-form="cust-password">
            <label>Current password ${pwField('old', 'current-password', '')}</label>
            <label>New password ${pwField('new', 'new-password', 'At least 6 characters')}</label>
            <button class="btn small">Change password</button>
          </form>
          <details class="pw-remove"><summary>Remove my password</summary>
            <form class="stack" data-form="cust-pw-remove"><label>Current password ${pwField('old', 'current-password', '')}</label><button class="btn ghost small danger">Remove password</button></form>
          </details>`
        : `<p class="small muted">Optional. Add one if you want to sign in with your number and a password instead of an order number.</p>
          <form class="stack" data-form="cust-password">
            <label>New password ${pwField('new', 'new-password', 'At least 6 characters')}</label>
            <label>Type it again ${pwField('again', 'new-password', '')}</label>
            <button class="btn small">Add password</button>
          </form>`}
      </div>`;
    return `<div class="acct-wrap">
      <div class="acct-hero">
        <span class="acct-avatar" aria-hidden="true">${esc((d.name || d.phone || '?').trim()[0].toUpperCase())}</span>
        <div><h1>${esc(d.name || 'My account')}</h1><p class="muted">${esc(d.phone)}${since ? ' · Member since ' + esc(since) : ''}</p></div>
        <button class="btn ghost small" data-action="cust-logout">Sign out</button>
      </div>
      <div class="seg acct-tabs" role="tablist"><a role="tab" class="${tab === 'orders' ? 'on' : ''}" href="#/account">My orders (${d.orders.length})</a><a role="tab" class="${tab === 'profile' ? 'on' : ''}" href="#/account?tab=profile">Profile</a></div>
      ${tab === 'profile' ? profileHtml : ordersHtml}
    </div>`;
  }

  function accountPage() {
    const a = state.account;
    if (BE) return customerAccount();
    if (!a.loggedIn) {
      setMeta('Account | Relaxo', 'Sign in to see orders and points.');
      return `<h1>Sign in</h1>
        <p class="muted">Demo sign-in. No password is checked and no real account is created.</p>
        <form class="stack" data-form="login">
          <label>Name <input name="name" required autocomplete="name"></label>
          <label>Email <input name="email" type="email" required autocomplete="email"></label>
          <button class="btn small">Sign in (demo)</button>
        </form>
        <p class="muted">Or continue with</p>
        <div class="row"><button class="btn ghost small" data-action="social" data-provider="Google">Google (demo)</button><button class="btn ghost small" data-action="social" data-provider="Facebook">Facebook (demo)</button></div>`;
    }
    setMeta('Account | Relaxo', 'Your orders, points and gift cards.');
    const mine = state.orders.filter((o) => o.customer.email && o.customer.email === a.email);
    return `<h1>Hi, ${esc(a.name)}</h1>
      <p>Loyalty points: <strong>${a.points}</strong> · Account type: ${a.business ? (a.pending ? 'Business (pending approval)' : 'Business (approved)') : 'Personal'}</p>
      <p><button class="link" data-action="logout">Sign out</button></p>
      <h2>Your orders</h2>
      ${mine.length ? `<ul class="plain">${mine.map((o) => `<li><a href="#/order/${o.id}">${o.id}</a> · ${esc(o.status)} · ${money(o.total)}</li>`).join('')}</ul>` : '<p class="muted">No orders with this email yet.</p>'}
      <h2>Gift cards in this browser (demo)</h2>
      ${state.giftCards.length ? `<ul class="plain">${state.giftCards.map((g) => `<li>${g.code}: ${money(g.balance)} left</li>`).join('')}</ul>` : '<p class="muted">None yet.</p>'}`;
  }

  function giftCardsPage() {
    setMeta('Gift cards | Relaxo', 'Buy a gift card or check its balance.');
    if (!ST().gift.on) return '<h1>Gift cards</h1><p class="empty">Gift cards are not available right now.</p>';
    return `<h1>Gift cards</h1>
      <p class="muted">A Relaxo gift card is the easiest present for a new home. Choose an amount and we will call you to take payment and send the code.</p>
      <div class="two">
        <form class="stack" data-form="buy-gift">
          <h2>Buy a gift card</h2>
          <label>Amount <select name="amount">${ST().gift.amounts.map((n) => `<option value="${n}">${money(n)}</option>`).join('')}</select></label>
          <label>Recipient name <input name="to" autocomplete="off"></label>
          <label>Message <textarea name="message" rows="2"></textarea></label>
          <button class="btn small">${BE ? 'Request gift card' : 'Create gift card'}</button>
        </form>
        <form class="stack" data-form="check-gift">
          <h2>Check balance</h2>
          <label>Gift card code <input name="code" required placeholder="GC-XXXX-XXXX" autocomplete="off"></label>
          <button class="btn ghost small">Check balance</button>
        </form>
      </div>`;
  }

  function businessPage() {
    setMeta('Business and wholesale | Relaxo', 'Apply for a business account with wholesale pricing.');
    const a = state.account;
    const status = a.business ? (a.pending ? '<p class="notice">Your application is pending review.</p>' : '<p class="notice">Your business account is approved. Business pricing applies.</p>') : '';
    return `<h1>Business and wholesale</h1>
      ${ST().wholesale.on ? `<p class="muted">Approved business accounts get ${ST().wholesale.pct}% off when buying ${ST().wholesale.minQty} or more of an item.</p>` : '<p class="muted">Wholesale accounts are not open right now. Contact us for bulk orders.</p>'}
      ${status}
      <form class="stack" data-form="b2b-apply">
        <label>Company name <input name="company" required></label>
        <label>Trade licence number <input name="licence" autocomplete="off"></label>
        <label>Contact name <input name="contact" required autocomplete="name"></label>
        <label>Email <input name="email" type="email" required autocomplete="email"></label>
        <label>Expected monthly units <select name="volume"><option>10–50</option><option>51–200</option><option>200+</option></select></label>
        <button class="btn small">Apply</button>
      </form>`;
  }

  function campaignPage(m) {
    const c = R.CAMPAIGNS.find((x) => x.slug === decodeURIComponent(m[1]));
    if (!c) return notFound('That campaign is not available.');
    setMeta(`${c.title} | Relaxo`, c.text);
    const list = shopProducts().filter((p) => (!c.category || p.category === c.category) && (!c.tag || p.tags.includes(c.tag)));
    return `<section class="campaign-hero"><h1>${esc(c.title)}</h1><p>${esc(c.text)}</p></section>
      ${list.length ? grid(list) : '<p class="empty">No products in this campaign yet.</p>'}`;
  }

  function policyPage(m) {
    const key = decodeURIComponent(m[1]);
    const base = R.POLICIES[key];
    if (!base) return notFound('That page is not available.');
    const pol = Object.assign({}, base);
    if (key === 'returns') {
      const r = ST().returns;
      pol.title = 'Refund and returns policy';
      pol.points = r.on ? [[`${r.days} day${r.days == 1 ? '' : 's'} to ask`, 'Ask for a return or exchange within this time after delivery.'], ['Damaged or wrong?', 'We replace it at no cost. Tell us the same day with photos.'], [`Refund as ${String(r.refund || 'store credit').toLowerCase()}`, 'Once we receive and check the item.']]
        : [['Damaged or wrong?', 'We replace it at no cost. Tell us the same day with photos.']];
      const text = String(r.policy || returnPolicyDraft(ST()));
      const paras = text.split('\n\n').filter(Boolean);
      const isDraft = text.trim() === returnPolicyDraft(Object.assign({}, ST(), { businessName: ST().businessName })).trim();
      pol.sections = !r.on ? [{ h: 'Our policy', p: paras }]
        : isDraft ? paras.map((t, i) => ({ h: ['When you can ask', 'Condition of the item', 'Damaged or wrong items', 'Return delivery', 'Refunds', 'Items that cannot be returned', 'How to start a return'][i] || 'More', p: [t] }))
        : [{ h: 'Our returns policy', p: paras }];
      if (!isDraft) pol.sections.push({ h: 'Start a return', p: ['Use the Returns page with your order number, or call or WhatsApp us. We reply within one working day.'] });
    }
    setMeta(`${pol.title} | Relaxo`, pol.intro || pol.title);
    const st = state.site;
    const wa = (st.whatsapp || '').replace(/[^0-9]/g, '');
    const slug = (h, i) => 'p' + (i + 1);
    return `<article class="policy">
      <header class="policy-head"><p class="policy-kicker">Policies</p><h1>${esc(pol.title)}</h1>${pol.intro ? `<p class="policy-intro">${esc(pol.intro)}</p>` : ''}${pol.updated ? `<p class="small muted">Last updated ${esc(pol.updated)}</p>` : ''}</header>
      ${pol.points && pol.points.length ? `<div class="policy-points">${pol.points.map(([t, d]) => `<div><strong>${esc(t)}</strong><span>${esc(d)}</span></div>`).join('')}</div>` : ''}
      <div class="policy-body">
        ${pol.sections.length > 2 ? `<nav class="policy-toc" aria-label="On this page"><p>On this page</p>${pol.sections.map((x, i) => `<a href="#/policy/${key}" data-action="policy-jump" data-to="${slug(x.h, i)}">${esc(x.h)}</a>`).join('')}</nav>` : ''}
        <div class="policy-text">${pol.sections.map((x, i) => `<section id="${slug(x.h, i)}"><h2><span>${String(i + 1).padStart(2, '0')}</span>${esc(x.h)}</h2>${x.p.map((t) => `<p>${esc(t)}</p>`).join('')}</section>`).join('')}
          <aside class="policy-help"><strong>Questions?</strong><span>We are happy to help.</span><div>${st.phone ? `<a class="btn small" href="tel:${esc(st.phone.replace(/[^0-9+]/g, ''))}">Call ${esc(st.phone)}</a>` : ''}${wa ? `<a class="btn ghost small" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp us</a>` : ''}</div></aside>
        </div>
      </div>
      <nav class="policy-more">${[['shipping', 'Shipping and delivery'], ['returns', 'Refund and returns'], ['privacy', 'Privacy policy'], ['terms', 'Terms and conditions']].filter(([k]) => k !== key).map(([k, l]) => `<a href="#/policy/${k}">${l}</a>`).join('')}</nav>
    </article>`;
  }

  function contactPage() {
    setMeta('Contact us | Relaxo', 'Call, message or visit Relaxo Bean Bag.');
    const st = state.site;
    const tel = (st.phone || '').replace(/[^0-9+]/g, '');
    const wa = (st.whatsapp || '').replace(/[^0-9]/g, '');
    return `<h1>Contact us</h1>
      <p class="muted">Questions about a bean bag, an order or a delivery? We reply fastest on WhatsApp and Live chat.</p>
      <div class="two contact-grid">
        <div class="contact-list">
          ${st.phone ? `<p><span>Phone</span><a href="tel:${esc(tel)}">${esc(st.phone)}</a></p>` : ''}
          ${wa ? `<p><span>WhatsApp</span><a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">Message us</a></p>` : ''}
          ${st.email ? `<p><span>Email</span><a href="mailto:${esc(st.email)}">${esc(st.email)}</a></p>` : ''}
          ${st.address ? `<p><span>Address</span>${esc(st.address)}</p>` : ''}
          ${st.facebook ? `<p><span>Facebook</span><a href="${esc(st.facebook)}" target="_blank" rel="noopener">Relaxo Bean Bag</a></p>` : ''}
        </div>
        <form class="stack" data-form="contact">
          <h2>Send a message</h2>
          <label>Name <input name="name" required autocomplete="name"></label>
          <label>Phone or email <input name="contact" required></label>
          <label>Message <textarea name="text" rows="4" required></textarea></label>
          <button class="btn">Send message</button>
        </form>
      </div>`;
  }

  /* ---------- incomplete checkouts: phone typed but no order ---------- */
  function draftId() {
    let d = ''; try { d = sessionStorage.getItem('relaxo-draft') || ''; } catch (e) { /* ignore */ }
    if (!d) { d = 'D' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('relaxo-draft', d); } catch (e) { /* ignore */ } }
    return d;
  }
  function newDraftId() { try { sessionStorage.removeItem('relaxo-draft'); } catch (e) { /* ignore */ } }
  let draftTimer = null; let draftLast = '';
  function queueDraft(f, t) {
    if (!FT().drafts || !f) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      const fd = new FormData(f);
      const phone = String(fd.get('phone') || '').replace(/[\s-]/g, '');
      if (!/^(\+?880|0)1[3-9]\d{8}$/.test(phone)) return;
      const name = String(fd.get('name') || '').trim().slice(0, 80);
      const data = {
        items: t.lines.map((x) => ({ productId: x.p.id, name: x.p.name, label: x.v.label, qty: x.l.qty, unit: x.unit })),
        total: t.total, address: String(fd.get('address') || '').trim().slice(0, 300), zone: String(fd.get('zone') || ''),
        district: String(fd.get('district') || ''), landing: onLanding() ? lpc.slug : '', source: orderSource(), page: (location.hash || '#/').slice(0, 120),
      };
      const sig = JSON.stringify([phone, name, data]);
      if (sig === draftLast) return;
      draftLast = sig;
      const id = draftId();
      if (BE) { if (BE.saveDraft) BE.saveDraft(id, phone, name, data).catch(() => {}); return; }
      const ex = state.drafts.find((d) => d.session_id === id);
      if (ex && ex.status !== 'open') return;
      if (ex) Object.assign(ex, { phone, name, data, updated_at: new Date().toISOString() });
      else state.drafts.unshift({ session_id: id, phone, name, data, status: 'open', created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      state.drafts = state.drafts.slice(0, 300);
      save();
    }, 1200);
  }

  const LP_TXT = {
    bn: {
      order: 'অর্ডার করুন', formTitle: 'অর্ডার করতে নিচের ফর্মটি পূরণ করুন', noAdvance: 'অগ্রিম কোনো টাকা লাগবে না। পণ্য হাতে পেয়ে টাকা দিন।',
      name: 'আপনার নাম', phone: 'মোবাইল নম্বর', address: 'সম্পূর্ণ ঠিকানা', addressPh: 'বাসা/রোড, এলাকা, থানা, জেলা', area: 'ডেলিভারি এলাকা', pay: 'পেমেন্ট',
      qty: 'পরিমাণ', option: 'রং বা সাইজ বেছে নিন', addons: 'সাথে নিতে পারেন', place: 'অর্ডার কনফার্ম করুন', payNext: 'পেমেন্ট করুন',
      endsIn: 'অফার শেষ হতে বাকি', days: 'দিন', hrs: 'ঘণ্টা', min: 'মিনিট', sec: 'সেকেন্ড', reviews: 'ক্রেতাদের মতামত', faq: 'সাধারণ জিজ্ঞাসা',
      call: 'কল করুন', why: 'কেন এটি নেবেন', total: 'মোট', free: 'ফ্রি ডেলিভারি', save: 'সাশ্রয়', ended: 'এই অফারটি এখন বন্ধ আছে',
      toShop: 'সব পণ্য দেখুন', cod: 'ক্যাশ অন ডেলিভারি', check: 'দেখে নিয়ে পেমেন্ট', fast: 'সারা দেশে ডেলিভারি', note: 'বিশেষ কিছু বলতে চাইলে (ঐচ্ছিক)',
      items: 'আপনার অর্ডার', guarantee: 'আমাদের প্রতিশ্রুতি', video: 'ভিডিও', gallery: 'ছবি',
      errName: 'আপনার নাম লিখুন।', errPhone: 'সঠিক মোবাইল নম্বর দিন, যেমন 01XXXXXXXXX।', errAddr: 'সম্পূর্ণ ঠিকানা লিখুন: বাসা/রোড, এলাকা, থানা, জেলা।',
      stockLeft: (n) => `মাত্র ${n}টি বাকি আছে`, wa: 'WhatsApp-এ অর্ডার',
      sub: 'পণ্যের দাম', del: 'ডেলিভারি চার্জ', freeShort: 'ফ্রি', codFee: 'ক্যাশ অন ডেলিভারি চার্জ', withDel: 'মোট, ডেলিভারি সহ',
    },
    en: {
      order: 'Order now', formTitle: 'Fill in the form to order', noAdvance: 'No advance payment. Pay when it arrives.',
      name: 'Your name', phone: 'Mobile number', address: 'Full address', addressPh: 'House/road, area, thana, district', area: 'Delivery area', pay: 'Payment',
      qty: 'Quantity', option: 'Choose a colour or size', addons: 'Add to your order', place: 'Confirm order', payNext: 'Continue to pay',
      endsIn: 'Offer ends in', days: 'days', hrs: 'hours', min: 'min', sec: 'sec', reviews: 'What customers say', faq: 'Questions', call: 'Call us',
      why: 'Why you will love it', total: 'Total', free: 'Free delivery', save: 'Save', ended: 'This offer is not running right now', toShop: 'See all products',
      cod: 'Cash on delivery', check: 'Check, then pay', fast: 'Delivery all over Bangladesh', note: 'Anything else? (optional)', items: 'Your order',
      guarantee: 'Our promise', video: 'Video', gallery: 'Photos',
      errName: 'Enter your name.', errPhone: 'Enter a valid mobile number, for example 01XXXXXXXXX.', errAddr: 'Type your full address: house/road, area, thana, district.',
      stockLeft: (n) => `Only ${n} left`, wa: 'Order on WhatsApp',
      sub: 'Subtotal', del: 'Delivery', freeShort: 'Free', codFee: 'Cash on delivery fee', withDel: 'Total with delivery',
    },
  };
  const lpT = () => { const L = lpc && landingBySlug(lpc.slug); return LP_TXT[(L && L.lang) || 'bn'] || LP_TXT.bn; };
  const LP_SECTIONS = ['hero', 'countdown', 'video', 'benefits', 'gallery', 'reviews', 'guarantee', 'faq', 'order'];
  function lpVideo(url) {
    const u = String(url || '').trim();
    let m = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    if (m) return `<div class="lp-video"><iframe src="https://www.youtube-nocookie.com/embed/${esc(m[1])}?rel=0" title="Video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
    if (/facebook\.com|fb\.watch/.test(u)) return `<div class="lp-video"><iframe src="https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u)}&show_text=false" title="Video" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
    if (/\.(mp4|webm)(\?|$)/i.test(u)) return `<div class="lp-video"><video src="${esc(u)}" controls playsinline preload="metadata"></video></div>`;
    return '';
  }
  function lpCountEnd(L) {
    const c = L.countdown || {};
    if (c.mode === 'date' && c.end) { const t = new Date(c.end).getTime(); return t > Date.now() ? t : 0; }
    if (c.mode === 'evergreen') {
      const k = 'relaxo-lp-end-' + L.slug; const ms = Math.max(1, Number(c.hours) || 24) * 36e5;
      let t = 0; try { t = Number(localStorage.getItem(k)) || 0; } catch (e) { /* ignore */ }
      if (t < Date.now()) { t = Date.now() + ms; try { localStorage.setItem(k, String(t)); } catch (e) { /* ignore */ } }
      return t;
    }
    return 0;
  }
  let lpTimer = null;
  function lpTick() {
    const els = document.querySelectorAll('.lp-count[data-end]');
    if (!els.length) { clearInterval(lpTimer); lpTimer = null; return; }
    els.forEach((el) => {
      const left = Math.max(0, Number(el.dataset.end) - Date.now());
      const parts = [Math.floor(left / 864e5), Math.floor(left / 36e5) % 24, Math.floor(left / 6e4) % 60, Math.floor(left / 1e3) % 60];
      el.querySelectorAll('b').forEach((b, i) => { b.textContent = String(parts[i]).padStart(2, '0'); });
    });
  }
  function lpItemsHtml(lines) {
    return lines.map((x) => `<li><span class="sum-pic">${productPic(x.p)}<b>${x.l.qty}</b></span><span class="sum-name">${esc(x.p.name)}${x.v.label !== 'Standard' ? `<small>${esc(x.v.label)}</small>` : ''}</span><span class="sum-price">${money(x.total)}</span></li>`).join('');
  }
  function lpPick(L, p) {
    const T = lpT();
    const v = variantOf(p, lpc.vid);
    const vs = p.variants; const sp = priceSpan(p);
    return `${vs.length > 1 ? `<p class="lp-lbl">${T.option}</p><div class="lp-vars">${vs.map((x) => `<button type="button" class="lp-var${x.id === v.id ? ' on' : ''}" data-action="lp-var" data-vid="${esc(x.id)}" ${x.stock > 0 ? '' : 'disabled'}>${x.hex ? `<i style="background:${esc(x.hex)}"></i>` : ''}${esc(x.label)}${sp.max > sp.min ? ` <b>${money(lpUnit(L, p, true, x))}</b>` : ''}</button>`).join('')}</div>` : ''}
      <div class="lp-qrow"><span class="lp-lbl">${T.qty}</span><div class="stepper" role="group" aria-label="${T.qty}"><button type="button" data-action="lp-qty" data-d="-1" aria-label="−">−</button><input value="${lpc.qty}" readonly aria-label="${T.qty}"><button type="button" data-action="lp-qty" data-d="1" aria-label="+">+</button></div></div>
      ${(L.addons || []).length ? `<p class="lp-lbl">${T.addons}</p><div class="lp-addons">${L.addons.map((a) => { const q = productById(a.productId); if (!q || q.id === p.id) return ''; const qv = buyVariant(q); const out = !qv || qv.stock <= 0; const u = lpUnit(L, q, false, qv); return `<label class="lp-addon${out ? ' out' : ''}"><input type="checkbox" name="lp-addon" value="${esc(q.id)}" ${lpc.addons.includes(q.id) ? 'checked' : ''} ${out ? 'disabled' : ''}><span class="lp-add-pic">${productPic(q)}</span><span class="lp-add-name">${esc(q.name)}${a.note ? `<small>${esc(a.note)}</small>` : ''}</span><span class="lp-add-price">+ ${money(u)}${u < vPrice(q, qv) ? ` <s>${money(vPrice(q, qv))}</s>` : ''}</span></label>`; }).join('')}</div>` : ''}`;
  }
  const lpPrices = (L, p, v) => { const unit = lpUnit(L, p, true, v); const b = vPrice(p, v); return { unit, regular: unit < b ? b : vWas(p, v) }; };
  const lpPriceHtml = (unit, regular) => `<strong>${money(unit)}</strong>${regular ? ` <s>${money(regular)}</s> <span class="lp-save">${lpT().save} ${money(regular - unit)}</span>` : ''}`;
  function lpRefresh() {
    const L = lpc && landingBySlug(lpc.slug); const p = L && productById(L.productId);
    if (!p) return;
    const box = document.querySelector('.lp-pick'); if (box) box.innerHTML = lpPick(L, p);
    const v = variantOf(p, lpc.vid);
    const pr = document.querySelector('.lp-price'); if (pr) { const x = lpPrices(L, p, v); pr.innerHTML = lpPriceHtml(x.unit, x.regular); }
    const img = document.querySelector('.lp-hero-img'); if (img && v.image) img.innerHTML = photo(v.image, p.name, PDP_SIZES);
    const f = document.getElementById('checkout-form'); if (f) updateSummary(f);
  }
  function landingPage(m) {
    const slug = decodeURIComponent(m[1]);
    const L = landingBySlug(slug);
    const staff = BE ? !!BE.role : !!sessionStorage.getItem('relaxo-admin-role');
    const p = L && productById(L.productId);
    if (!L || !p || p.hidden || !FT().landing || (L.active === false && !staff)) {
      setMeta('Offer | Relaxo', '');
      const T = LP_TXT[(L && L.lang) || 'bn'];
      return `<section class="empty-state lp-ended"><h1>${T.ended}</h1><p><a class="btn" href="#/shop">${T.toShop}</a></p></section>`;
    }
    if (!lpc || lpc.slug !== slug) {
      const first = p.variants.find((x) => x.stock > 0) || p.variants[0];
      lpc = { slug, vid: first.id, qty: 1, addons: [], started: false };
      track('view_item', { productId: p.id, landing: slug });
      let seen = false; try { seen = sessionStorage.getItem('relaxo-lpv-' + slug) === '1'; sessionStorage.setItem('relaxo-lpv-' + slug, '1'); } catch (e) { /* ignore */ }
      if (!seen && !staff) {
        if (BE) { if (BE.landingView) BE.landingView(slug).catch(() => {}); }
        else { state.landingViews = state.landingViews || {}; state.landingViews[slug] = (state.landingViews[slug] || 0) + 1; save(); }
      }
    }
    const T = lpT();
    setMeta(`${L.headline || p.name} | ${ST().businessName || 'Relaxo'}`, L.subheadline || p.description || '');
    const v = variantOf(p, lpc.vid);
    const { unit, regular } = lpPrices(L, p, v);
    const off = regular ? Math.round((1 - unit / regular) * 100) : 0;
    const stock = stockOf(p);
    const imgs = (L.images && L.images.length ? L.images : p.images || []).filter(Boolean);
    const heroImg = imgs[0] ? photo(imgs[0], p.name, PDP_SIZES) : productPic(p, v.hex);
    const end = lpCountEnd(L);
    const ph = state.site.phone || '';
    const reviewsText = (L.testimonials || []).filter((r) => r && r.text);
    const autoReviews = L.autoReviews === false ? [] : reviewsFor(p.id).slice(0, 6);
    const shots = (L.reviewImages || []).filter(Boolean);
    const firstPay = (payOptions()[0] || ['cod'])[0];
    const codOn = payOptions().some(([k]) => k === 'cod');
    const t = computeTotals({ zone: (ST().zones[0] || {}).zone, delivery: 'delivery', payment: firstPay });
    const cta = esc(L.cta || T.order);
    const go = `<button type="button" class="btn lp-cta" data-action="lp-go">${cta}</button>`;
    const S = {
      hero: () => `<section class="lp-hero">
        <div class="lp-hero-img">${heroImg}${L.badge ? `<span class="lp-badge">${esc(L.badge)}</span>` : off ? `<span class="lp-badge">-${off}%</span>` : ''}</div>
        <div class="lp-hero-text">
          <h1>${esc(L.headline || p.name)}</h1>
          ${L.subheadline ? `<p class="lp-sub">${esc(L.subheadline)}</p>` : ''}
          <p class="lp-price">${lpPriceHtml(unit, regular)}</p>
          ${L.stockNote ? `<p class="lp-stock">${esc(L.stockNote)}</p>` : stock > 0 && stock <= 10 ? `<p class="lp-stock">${T.stockLeft(stock)}</p>` : ''}
          ${go}
          <ul class="lp-trust"><li>${codOn ? T.cod : T.fast}</li><li>${L.freeDelivery && lpOffersOk() ? T.free : T.check}</li>${ph ? `<li><a href="tel:${esc(ph)}">${T.call}: ${esc(ph)}</a></li>` : `<li>${T.fast}</li>`}</ul>
        </div></section>`,
      countdown: () => (end ? `<section class="lp-countdown"><p>${T.endsIn}</p><div class="lp-count" data-end="${end}">${[T.days, T.hrs, T.min, T.sec].map((u) => `<span><b>00</b><small>${u}</small></span>`).join('')}</div></section>` : ''),
      video: () => (L.videoUrl ? `<section class="lp-sec">${lpVideo(L.videoUrl)}</section>` : ''),
      benefits: () => { const b = (L.benefits || []).filter(Boolean); return b.length ? `<section class="lp-sec lp-benefits"><h2>${esc(L.benefitsTitle || T.why)}</h2><ul>${b.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${go}</section>` : ''; },
      gallery: () => (imgs.length > 1 ? `<section class="lp-sec"><div class="lp-gallery">${imgs.slice(1, 9).map((src) => photo(src, p.name)).join('')}</div></section>` : ''),
      reviews: () => (reviewsText.length || autoReviews.length || shots.length ? `<section class="lp-sec lp-reviews"><h2>${T.reviews}</h2>
        ${shots.length ? `<div class="lp-shots">${shots.map((src) => photo(src, T.reviews)).join('')}</div>` : ''}
        <div class="lp-quotes">${reviewsText.map((r) => `<blockquote><p class="stars">${starText(Math.max(1, Math.min(5, Number(r.rating) || 5)))}</p><p>${esc(r.text)}</p>${r.name ? `<cite>${esc(r.name)}</cite>` : ''}</blockquote>`).join('')}${autoReviews.map((r) => `<blockquote><p class="stars">${starText(r.rating)}</p><p>${esc(r.text)}</p><cite>${esc(r.author)}</cite></blockquote>`).join('')}</div>${go}</section>` : ''),
      guarantee: () => (L.guarantee ? `<section class="lp-sec lp-guarantee"><h2>${T.guarantee}</h2><p>${esc(L.guarantee).replace(/\n/g, '<br>')}</p></section>` : ''),
      faq: () => { const q = (L.faq || []).filter((x) => x && x.q); return q.length ? `<section class="lp-sec lp-faq"><h2>${T.faq}</h2>${q.map((x) => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a || '')}</p></details>`).join('')}</section>` : ''; },
      order: () => `<section class="lp-order" id="lp-order">
        <h2>${esc(L.formTitle || T.formTitle)}</h2>
        ${codOn ? `<p class="lp-note">${T.noAdvance}</p>` : ''}
        <div class="lp-box">
          <div class="lp-pick">${lpPick(L, p)}</div>
          <form class="stack lp-form" id="checkout-form" data-form="checkout" data-quick="1" novalidate>
            <input type="hidden" name="delivery" value="delivery">
            <label>${T.name} <input name="name" required autocomplete="name" value="${esc((BE && BE.customer() && BE.customer().name) || '')}"></label>
            <label>${T.phone} <input name="phone" type="tel" inputmode="numeric" required autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc((BE && BE.customer() && BE.customer().phone) || '')}"></label>
            <label>${T.address} <textarea name="address" rows="2" required autocomplete="street-address" placeholder="${T.addressPh}"></textarea></label>
            <fieldset class="lp-zones"><legend>${T.area}</legend>${ST().zones.map((z, i) => `<label class="radio lp-zone"><input type="radio" name="zone" value="${esc(z.zone)}" ${i === 0 ? 'checked' : ''}><span>${esc(z.zone)}</span><b>${ST().freeAll || (L.freeDelivery && lpOffersOk()) || !Number(z.fee) ? T.free : money(z.fee)}</b></label>`).join('')}</fieldset>
            <fieldset><legend>${T.pay}</legend><div class="pay-opts">${payOptions().map(([k, l]) => `<label class="radio pay-opt pay-${k}"><input type="radio" name="payment" value="${k}" ${k === firstPay ? 'checked' : ''}><span class="pay-name">${payLogo(k) ? `<img class="pay-opt-logo" src="${esc(payLogo(k))}" alt="${esc(l)}">${k === 'cod' ? `<span class="pay-cod-text">${esc(T.cod)}</span>` : ''}` : esc(l)}</span></label>`).join('')}</div></fieldset>
            <label class="lp-notefield">${T.note} <input name="note" maxlength="300" autocomplete="off"></label>
            <div class="lp-sum"><p class="lp-lbl">${T.items}</p><ul class="sum-items" id="lp-items">${lpItemsHtml(t.lines)}</ul><div id="summary">${summaryHtml(t)}</div></div>
            <div id="form-errors" class="errors" role="alert" tabindex="-1"></div>
            <button class="btn lp-submit" type="submit" id="checkout-go" data-label="${esc(T.place)}" data-pay="${esc(T.payNext)}">${MANUAL[firstPay] ? `${T.payNext} ${money(t.total)}` : T.place}</button>
          </form>
        </div></section>`,
    };
    const order = (L.sections && L.sections.length ? L.sections : LP_SECTIONS).filter((k) => S[k] && !(L.hidden || []).includes(k));
    if (!order.includes('order')) order.push('order');
    const waNo = String(state.site.whatsapp || '').replace(/[^0-9]/g, '');
    return `${L.active === false ? '<p class="notice">This landing page is turned off. Only staff can see it.</p>' : ''}
      <div class="lp lp-${esc(L.theme || 'classic')}" ${L.lang === 'en' ? '' : 'lang="bn"'}>
        ${order.map((k) => S[k]()).join('')}
        ${L.showWhatsapp !== false && waNo ? `<p class="lp-wa"><a class="btn ghost" href="https://wa.me/${waNo}?text=${encodeURIComponent((L.lang === 'en' ? 'I want to order: ' : 'আমি অর্ডার করতে চাই: ') + p.name)}" target="_blank" rel="noopener">${T.wa}</a></p>` : ''}
      </div>
      <div class="lp-sticky"><span><b>${money(t.total)}</b><small>${T.withDel}</small></span><button type="button" class="btn" data-action="lp-go">${cta}</button></div>`;
  }
  function lpHeader() {
    const ph = state.site.phone || '';
    return `<div class="lp-head"><a href="#/" class="lp-logo"><img src="/logo-wide.png" alt="${esc(ST().businessName || 'Relaxo Bean Bag')}"></a>${ph ? `<a class="lp-call" href="tel:${esc(ph)}">${esc(ph)}</a>` : ''}</div>`;
  }

  function notFound(msg) {
    setMeta('Not found | Relaxo', 'Page not found.');
    return `<section class="empty-state"><h1>Page not found</h1><p>${esc(msg || '')}</p><p><a href="#/">Back to home</a></p></section>`;
  }

  const ROUTES = [
    [/^#\/invoice\/([^/?]+)$/, invoicePage],
    [/^#?\/?(?:\?.*)?$/, home],
    [/^#\/shop(?:\?.*)?$/, () => shopView(Object.fromEntries(hashParams()))],
    [/^#\/bundles$/, () => shopView({ cat: 'bundles' })],
    [/^#\/product\/([^/?]+)$/, productPage],
    [/^#\/cart$/, cartPage],
    [/^#\/checkout$/, checkoutPage],
    [/^#\/order\/([^/?]+)$/, orderPage],
    [/^#\/track(?:\?.*)?$/, trackPage],
    [/^#\/returns$/, returnsPage],
    [/^#\/wishlist$/, wishlistPage],
    [/^#\/compare$/, comparePage],
    [/^#\/account(?:\?.*)?$/, accountPage],
    [/^#\/gift-cards$/, giftCardsPage],
    [/^#\/business$/, businessPage],
    [/^#\/campaign\/([^/?]+)$/, campaignPage],
    [/^#\/l\/([^/?]+)(?:\?.*)?$/, landingPage],
    [/^#\/policy\/([^/?]+)$/, policyPage],
    [/^#\/contact$/, contactPage],
  ];

  /* ---------- chat widget ---------- */
  function chatSession() {
    let s = localStorage.getItem('relaxo-chat-session');
    if (!s) { s = 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); localStorage.setItem('relaxo-chat-session', s); }
    return s;
  }
  let chatSeen = 0;
  function renderChat() {
    const el = $('#chat');
    if (!el) return;
    const sid = chatSession();
    const msgs = state.chat.filter((m) => m.sessionId === sid);
    const meta = state.chatMeta[sid] || {};
    const online = state.site.chatOnline;
    const replies = msgs.filter((m) => m.from !== 'customer').length;
    if (chatOpen) chatSeen = replies;
    const unread = chatOpen ? 0 : Math.max(0, replies - chatSeen);
    const typed = $('#chat-input') ? $('#chat-input').value : '';
    const fmt = (iso) => { try { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
    const waNo = String(state.site.whatsapp || '').replace(/[^0-9]/g, '');
    const lpP = onLanding() && productById((landingBySlug(lpc.slug) || {}).productId);
    const wa = FT().whatsappBtn && waNo && !(onLanding() && landingBySlug(lpc.slug).showWhatsapp === false) ? `<a class="wa-fab" href="https://wa.me/${waNo}${lpP ? '?text=' + encodeURIComponent('আমি অর্ডার করতে চাই: ' + lpP.name) : ''}" target="_blank" rel="noopener" aria-label="WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg></a>` : '';
    if (!FT().chat || (onLanding() && !chatOpen)) { el.innerHTML = wa ? `<div class="chat">${wa}</div>` : ''; return; }
    el.innerHTML = `<div class="chat">${wa}
      ${chatOpen ? `<div class="chat-panel" role="dialog" aria-label="Live chat with Relaxo">
        <div class="chat-head"><img src="icons/mark.png" alt=""><div><strong>Relaxo support</strong><span class="${online ? 'on' : 'off'}">${online ? 'Online now' : 'Offline. We reply when we are back.'}</span></div><button class="link" data-action="chat-toggle" aria-label="Close chat">✕</button></div>
        <div class="chat-log" aria-live="polite">
          <p class="bub agent">${esc(state.site.chatGreeting)}</p>
          ${msgs.map((m) => `<p class="bub ${m.from}">${esc(m.text)}<time>${m.from === 'agent' ? 'Relaxo · ' : m.from === 'bot' ? 'Auto reply · ' : ''}${fmt(m.at)}</time></p>`).join('')}
        </div>
        <form data-form="chat" class="chat-form">
          ${meta.name ? '' : '<div class="chat-who"><label class="sr" for="chat-name">Your name</label><input id="chat-name" name="name" autocomplete="name" placeholder="Your name (optional)"><label class="sr" for="chat-phone">Mobile</label><input id="chat-phone" name="phone" type="tel" autocomplete="tel" placeholder="Mobile (optional)"></div>'}
          <div class="chat-send"><label class="sr" for="chat-input">Message</label><input id="chat-input" name="text" autocomplete="off" placeholder="Type a message"><button class="btn small">Send</button></div>
        </form>
      </div>` : ''}
      <button class="chat-fab" data-action="chat-toggle" aria-expanded="${chatOpen}">${chatOpen ? 'Close chat' : `<span class="dot ${online ? 'on' : 'off'}"></span>Live chat${unread ? ` <b>${unread}</b>` : ''}`}</button>
    </div>`;
    if (chatOpen) {
      const i = $('#chat-input'); if (i) { i.value = typed; i.focus(); }
      const log = $('.chat-log'); if (log) log.scrollTop = log.scrollHeight;
    }
  }

  function botReply(t) {
    const s = t.toLowerCase();
    if (/order|track/.test(s)) return 'You can track an order on the Track order page with your order number and mobile number.';
    if (/return|exchange|refund/.test(s)) return 'You can request a return or exchange on the Returns page. Staff review each request.';
    if (/deliver|pickup|pick up|shipping/.test(s) && ST().freeAll) return 'Delivery is free all over Bangladesh. It takes about 1 day in Dhaka and 2–3 days outside Dhaka.';
    if (/deliver|pickup|pick up|shipping/.test(s)) return 'Delivery takes about 1 day in Dhaka and 2–3 days outside Dhaka.';
    return 'Thanks for your message. Our team will reply here shortly.';
  }

  /* ---------- rendering and events ---------- */
  function render() {
    document.documentElement.classList.remove('deep');
    if (/access_token=|type=recovery|error_description=/.test(location.hash)) { const a = $('#app'); if (a) a.innerHTML = '<p class="loading">Signing you in…</p>'; return; }
    const h = location.hash || (ADMIN_PAGE ? '#/admin' : '#/');
    if (!ADMIN_PAGE && h.indexOf('#/admin') === 0) { location.replace('/admin' + h); return; } // old admin links still work
    if (ADMIN_PAGE && !/^#\/(admin|invoice)/.test(h)) { location.href = '/' + h; return; } // store pages open in the store
    if (h.indexOf('#/admin') === 0) {
      document.title = 'Relaxo admin';
      $('#header').innerHTML = '';
      $('#footer').innerHTML = '';
      $('#chat').innerHTML = '';
      if ($('#bag')) $('#bag').innerHTML = '';
      document.body.classList.add('in-admin');
      if (BE && BE.role) { try { localStorage.setItem('relaxo-staff', '1'); } catch (e) { /* ignore */ } } // staff visits are not counted
      $('#app').innerHTML = window.RELAXO_ADMIN.render(h);
      if (window.RELAXO_ADMIN.after) window.RELAXO_ADMIN.after();
      return;
    }
    document.body.classList.remove('in-admin');
    const gone = (l) => { const p = productById(l.productId); return !!p && !!p.hidden; };
    if (state.cart.some(gone)) { state.cart = state.cart.filter((l) => !gone(l)); save(); setTimeout(() => toast('An item in your cart is not available right now, so we removed it.'), 400); }
    if (state.buyNow && gone(state.buyNow)) state.buyNow = null;
    const fts = FT();
    document.body.classList.toggle('no-wish', !fts.wishlist);
    document.body.classList.toggle('no-compare', !fts.compare);
    const lpm = h.match(/^#\/l\/([^/?]+)/);
    const lpL = lpm && fts.landing ? landingBySlug(decodeURIComponent(lpm[1])) : null;
    const lpMin = !!(lpL && lpL.minimal !== false);
    document.body.classList.toggle('on-lp', !!lpm);
    document.body.classList.toggle('on-inv', /^#\/invoice\//.test(h));
    document.body.classList.toggle('on-cart', /^#\/cart/.test(h) && state.cart.length > 0);
    $('#header').innerHTML = lpMin ? lpHeader() : header();
    $('#footer').innerHTML = lpMin ? `<p class="lp-foot">© ${new Date().getFullYear()} ${esc(ST().businessName || 'Relaxo Bean Bag')} · <a href="#/policy/returns">Returns</a> · <a href="#/contact">Contact</a></p>` : footer();
    if (!lpm) lpc = null;
    loadPixel();
    let html = null;
    for (const [re, fn] of ROUTES) {
      const m = h.match(re);
      if (m) { html = fn(m); break; }
    }
    if (html === null) html = notFound('');
    const note = flash;
    flash = '';
    $('#app').innerHTML = note + html;
    const bag = $('#bag');
    if (bag && lpMin) bag.innerHTML = '';
    else if (bag) {
      const n = state.cart.reduce((a, l) => a + l.qty, 0);
      const here = location.hash || '#/';
      const on = (h) => (here.indexOf(h) === 0 ? ' class="on"' : '');
      bag.innerHTML = `<a href="#/shop"${on('#/shop')}>${ICON.shop}<span>Shop</span></a><a href="#/wishlist"${on('#/wishlist')}>${ICON.heart}<span>Saved</span></a><a href="#/cart"${on('#/cart')}>${ICON.bag}<b>${n}</b><span>Cart</span></a><a href="#/account"${on('#/account')}>${ICON.user}<span>Account</span></a>`;
    }
    visit.page();
    if (/^#\/product\//.test(h)) { const pid = (document.querySelector('[data-form="review"]') || { dataset: {} }).dataset.pid; if (pid !== rvPhotos.pid) { rvPhotos = []; rvPhotos.pid = pid; } drawRvPhotos(document.querySelector('[data-form="review"]')); }
    startSlider();
    startStrip();
    renderChat();
    if (document.querySelector('.lp-count[data-end]') && !lpTimer) { lpTick(); lpTimer = setInterval(lpTick, 1000); }
    const lpo = document.getElementById('lp-order'); const lps = document.querySelector('.lp-sticky');
    if (lpo && lps && 'IntersectionObserver' in window) new IntersectionObserver((es) => { lps.hidden = es[0].isIntersecting; }, { rootMargin: '0px 0px -30% 0px' }).observe(lpo);
  }

  const ACTIONS = {
    'home-tab'(el) { // only the products under the tabs change; the page stays where it is
      homeTab = el.dataset.tab === 'popular' ? 'popular' : 'new';
      document.querySelectorAll('[data-action="home-tab"]').forEach((b) => { const on = b.dataset.tab === homeTab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
      const box = document.getElementById('home-list'); if (!box) return;
      const y = window.scrollY; box.style.minHeight = box.offsetHeight + 'px'; box.innerHTML = grid(homeTab === 'popular' ? popularProducts() : newArrivals()); box.setAttribute('aria-labelledby', 'tab-' + homeTab);
      box.style.minHeight = ''; window.scrollTo(0, y);
    },
    'rv-photo'(el) { openPhotos([...el.parentElement.querySelectorAll('[data-action="rv-photo"]')], el); },
    'rv-drop'(el) { rvPhotos.splice(Number(el.dataset.i), 1); drawRvPhotos(el.closest('form')); },
    'lb-close'() { closePhotos(); }, 'lb-go'(el) { showPhoto(lb.i + Number(el.dataset.d)); },
    'login-by'(el) { loginBy = el.dataset.by; render(); },
    'pw-toggle'(el) { const i = el.parentElement.querySelector('input'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.textContent = show ? 'Hide' : 'Show'; el.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); },
    'policy-jump'(el) { const t = document.getElementById(el.dataset.to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    'ps-close'() { closePaySheet(); },
    'ps-back'() { if (paySheet && !paySheet.busy) { paySheet.err = ''; paySheet.step = Math.max(1, paySheet.step - 1); drawPaySheet(); } },
    'ps-sent'() { if (paySheet) { paySheet.step = 3; drawPaySheet(); } },
    'ps-copy'(el) {
      const t = el.dataset.text;
      const done = () => { el.textContent = 'Copied'; setTimeout(() => { if (el.isConnected) el.textContent = /^\d+$/.test(t) && t.length < 9 ? 'Copy amount' : 'Copy number'; }, 1500); };
      try { navigator.clipboard.writeText(t).then(done, () => toast(t)); } catch (e) { toast(t); }
    },
    'ps-finish'(el) { const h = el.getAttribute('href'); closePaySheet(); location.hash = h; render(); },
    slide(el) { const r = document.querySelector('.slider'); if (r && r._show) { r._show(r._get() + Number(el.dataset.dir)); clearInterval(slideTimer); } },
    'slide-to'(el) { const r = document.querySelector('.slider'); if (r && r._show) { r._show(Number(el.dataset.i)); clearInterval(slideTimer); } },
    'drawer-tab'(el) {
      document.querySelectorAll('.drawer-tabs button').forEach((b) => b.classList.toggle('on', b === el));
      document.querySelectorAll('.drawer-pane').forEach((p) => { p.hidden = p.dataset.pane !== el.dataset.tab; });
    },
    options(el) { openSheet(el.dataset.pid, el); },
    'sheet-close'() { closeSheet(); },
    'opt-pick'(el) { const c = el.dataset.ctx; if (!SEL[c]) return; SEL[c].vid = el.dataset.vid; optQty(c); optDraw(c); const n = document.querySelector(`[data-optbox="${c}"] [data-vid="${CSS.escape(el.dataset.vid)}"]`); if (n) n.focus({ preventScroll: true }); },
    'opt-step'(el) { const c = el.dataset.ctx; if (!SEL[c]) return; SEL[c].qty = (parseInt(SEL[c].qty, 10) || 1) + Number(el.dataset.d); const n = optQty(c); const i = document.querySelector(`[data-optqty="${c}"]`); if (i) i.value = n; },
    'opt-add'(el) {
      const c = el.dataset.ctx; const q = SEL[c]; if (!q) return;
      if (addToCart(q.pid, q.vid, optQty(c), el.getBoundingClientRect()) && c === 'sheet') closeSheet();
    },
    'opt-buy'(el) { const c = el.dataset.ctx; if (SEL[c]) goBuy(SEL[c].pid, SEL[c].vid, optQty(c)); },
    'shop-search'(el) {
      const f = el.closest('form'); const i = f.q;
      if (f.classList.contains('open')) { if (i.value.trim() || f.dataset.q) FORMS['shop-filter'](f); else { f.classList.remove('open'); el.setAttribute('aria-expanded', 'false'); } return; }
      f.classList.add('open'); el.setAttribute('aria-expanded', 'true'); i.focus();
    },
    'geo-pick'(el) { geoPick(el.closest('form'), el.dataset.v.split('|')); },
    menu(el) {
      const m = document.getElementById('menu');
      if (!m) return;
      m.hidden = !m.hidden;
      el.setAttribute('aria-expanded', String(!m.hidden));
    },
    qty(el) {
      const line = state.cart.find((l) => l.key === el.dataset.key);
      if (!line) return;
      const next = line.qty + parseInt(el.dataset.d, 10);
      if (next < 1) state.cart = state.cart.filter((l) => l !== line);
      else {
        const v = variantOf(productById(line.productId), line.variantId);
        if (next > v.stock) return toast(`Only ${v.stock} left in stock.`);
        line.qty = next;
      }
      save();
      render();
    },
    remove(el) { state.cart = state.cart.filter((l) => l.key !== el.dataset.key); save(); render(); },
    compare(el) {
      const pid = el.dataset.pid;
      if (state.compare.includes(pid)) state.compare = state.compare.filter((x) => x !== pid);
      else if (state.compare.length >= 3) toast('You can compare up to 3 products.');
      else state.compare.push(pid);
      save();
      render();
    },
    wish(el) {
      const pid = el.dataset.pid;
      if (state.wishlist.includes(pid)) state.wishlist = state.wishlist.filter((x) => x !== pid);
      else state.wishlist.push(pid);
      save();
      render();
    },
    social(el) {
      const prov = el.dataset.provider;
      state.account = Object.assign({}, state.account, { loggedIn: true, name: 'Sample ' + prov + ' user', email: 'sample-' + prov.toLowerCase() + '@example.com' });
      save();
      render();
    },
    async 'cust-logout'() { await BE.customerLogout(); acct = { data: null, loading: false, error: '' }; render(); },
    logout() {
      state.account = Object.assign({}, state.account, { loggedIn: false, name: '', email: '' });
      save();
      render();
    },
    install() { if (!deferredInstall) return; deferredInstall.prompt(); deferredInstall = null; render(); },
    'chat-toggle'() { chatOpen = !chatOpen; renderChat(); if (BE && chatOpen) BE.chatPull(state, chatSession()).then((n) => { if (n) renderChat(); }); },
    'lp-var'(el) { if (!lpc) return; lpc.vid = el.dataset.vid; lpRefresh(); },
    'lp-qty'(el) {
      if (!lpc) return;
      const L = landingBySlug(lpc.slug); const p = L && productById(L.productId); if (!p) return;
      const v = variantOf(p, lpc.vid); const max = Math.max(1, Math.min(Number(L.maxQty) || 10, v.stock));
      const next = lpc.qty + parseInt(el.dataset.d, 10);
      if (next > max) return toast(v.stock <= max ? `Only ${v.stock} left in stock.` : `Up to ${max} per order.`);
      lpc.qty = Math.max(1, next); lpRefresh();
    },
    'lp-go'() { const o = document.getElementById('lp-order'); if (o) { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => { const i = o.querySelector('input[name=name]'); if (i) i.focus({ preventScroll: true }); }, 500); } },
    'pdp-photo'(el) { const box = document.querySelector('.pdp-img'); if (box) box.innerHTML = photo(el.dataset.src, 'Product photo', PDP_SIZES); },
  };

  const FORMS = {
    'ps-number'(f) {
      const v = String(new FormData(f).get('sender') || '').replace(/[\s-]/g, '');
      if (!/^(\+?880|0)1[3-9]\d{8}$/.test(v)) { paySheet.err = `Enter your ${MANUAL[paySheet.k]} number, for example 01XXXXXXXXX.`; return drawPaySheet(); }
      paySheet.sender = v; paySheet.err = ''; paySheet.step = 2; drawPaySheet();
    },
    'ps-trx'(f) {
      const v = String(new FormData(f).get('trx') || '').replace(/\s/g, '').toUpperCase();
      paySheet.trx = v;
      if (!/^[A-Z0-9]{6,14}$/.test(v)) { paySheet.err = 'The TrxID has 6 to 14 letters and numbers. Copy it from the payment message.'; return drawPaySheet(); }
      paySheet.err = ''; paySheet.busy = true; drawPaySheet();
      placeOrder(paySheet.f, { sender: paySheet.sender, trxId: v });
    },
    async 'cust-login'(f) {
      const fd = new FormData(f);
      const box = document.getElementById('login-err');
      const btn = f.querySelector('button'); if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
      try {
        if (f.dataset.by === 'pw') await BE.customerLoginPw(String(fd.get('phone') || ''), String(fd.get('password') || ''));
        else await BE.customerLogin(String(fd.get('phone') || ''), String(fd.get('order') || ''));
        acct = { data: null, loading: false, error: '' }; render();
      } catch (e) { if (box) box.innerHTML = `<p>${esc(e.message)}</p>`; if (btn) { btn.disabled = false; btn.textContent = f.dataset.by === 'pw' ? 'Sign in' : 'Show my orders'; } }
    },
    async 'cust-password'(f) {
      const fd = new FormData(f);
      const nw = String(fd.get('new') || '');
      if (fd.has('again') && nw !== String(fd.get('again') || '')) return toast('The two passwords are not the same.');
      try { await BE.customerSetPassword(String(fd.get('old') || ''), nw); toast(fd.has('old') ? 'Password changed.' : 'Password added. You can now sign in with it.'); acct = { data: null, loading: false, error: '' }; render(); }
      catch (e) { toast(e.message); }
    },
    async 'cust-pw-remove'(f) {
      try { await BE.customerRemovePassword(String(new FormData(f).get('old') || '')); toast('Password removed. Sign in with an order number.'); acct = { data: null, loading: false, error: '' }; render(); }
      catch (e) { toast(e.message); }
    },
    async 'cust-profile'(f) {
      const fd = new FormData(f);
      const address = { division: String(fd.get('division') || ''), district: String(fd.get('district') || ''), upazila: String(fd.get('upazila') || ''), address: String(fd.get('address') || '').trim() };
      const un = String(fd.get('union') || ''); if (un && !address.address.toLowerCase().includes(un.toLowerCase())) address.address = [address.address, un].filter(Boolean).join(', '); // the union is kept with the exact address
      const btn = f.querySelector('button.btn'); if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
      try { await BE.customerSaveProfile(String(fd.get('name') || '').trim(), String(fd.get('email') || '').trim(), address); state.lastAddress = address.district ? address : state.lastAddress; save(); toast('Your details are saved.'); acct = { data: null, loading: false, error: '' }; render(); }
      catch (e) { toast(e.message); if (btn) { btn.disabled = false; btn.textContent = 'Save my details'; } }
    },
    'header-search'(f) {
      const q = String(new FormData(f).get('q') || '').trim();
      track('search', { q });
      save();
      location.hash = '#/shop?' + qs({ q });
    },
    'shop-filter'(f) {
      const fd = new FormData(f);
      const o = {};
      ['q', 'cat', 'tag', 'sort'].forEach((k) => { const v = String(fd.get(k) || '').trim(); if (v) o[k] = v; });
      if (o.q) { track('search', { q: o.q }); save(); }
      location.hash = '#/shop?' + qs(o);
    },
    'cart-coupon'(f) {
      state.cartCoupon = String(new FormData(f).get('coupon') || '').trim().toUpperCase();
      save();
      render();
    },
    checkout(f) { placeOrder(f); },
    review(f) {
      const fd = new FormData(f);
      const author = String(fd.get('author') || '').trim();
      const text = String(fd.get('text') || '').trim();
      if (!fd.get('rating')) return toast('Tap a star row to give your rating.');
      if (!author || !text) return toast('Add your name and review text.');
      const rv = { id: 'R' + Date.now().toString(36), productId: f.dataset.pid, author, rating: parseInt(fd.get('rating'), 10) || 5, text, status: 'pending', at: today() };
      const btn = f.querySelector('.btn'); if (btn.disabled) return undefined; btn.disabled = true; btn.textContent = rvPhotos.length ? 'Sending photos…' : 'Sending…';
      sendRvPhotos().then((ph) => { if (ph.length) rv.photos = ph; }).then(() => sendReview(rv)).catch((e) => { btn.disabled = false; btn.textContent = 'Submit review'; toast(e.message); });
      return undefined;
    },
    async track(f) {
      const fd = new FormData(f);
      if (BE) {
        const id = String(fd.get('id') || '').trim().toUpperCase(); const ph = String(fd.get('phone') || '').trim();
        try {
          const o = await BE.track(id, ph);
          if (o) { o.customer = Object.assign({}, o.customer, { phone: ph }); state.orders = state.orders.filter((x) => x.id !== o.id); state.orders.push(o); }
        } catch (e) { /* show not found */ }
      }
      location.hash = '#/track?' + new URLSearchParams({ id: String(fd.get('id') || '').trim().toUpperCase(), phone: String(fd.get('phone') || '').trim() }).toString();
    },
    return(f) {
      const fd = new FormData(f);
      const id = String(fd.get('orderId') || '').trim().toUpperCase();
      const reason = String(fd.get('reason') || '').trim();
      if (!BE && !state.orders.find((o) => o.id === id)) return toast('Enter a valid order number.');
      if (!reason) return toast('Tell us why you want to return or exchange.');
      if (BE) {
        BE.submit('return', { orderId: id, type: String(fd.get('type') || 'Return'), item: String(fd.get('item') || '').trim(), reason, status: 'Requested', at: today() })
          .then(() => { flash = '<p class="notice">Request received. Our team will contact you.</p>'; render(); }).catch((e) => toast(e.message));
        return;
      }
      state.returns.unshift({ id: 'RT' + (state.returns.length + 1001), orderId: id, type: String(fd.get('type') || 'Return'), item: String(fd.get('item') || '').trim(), reason, status: 'Requested', at: today() });
      save();
      flash = '<p class="notice">Request received. Staff review it in Admin, then the status changes here.</p>';
      render();
    },
    login(f) {
      const fd = new FormData(f);
      const name = String(fd.get('name') || '').trim();
      const email = String(fd.get('email') || '').trim();
      if (!name || !email) return toast('Enter your name and email.');
      state.account = Object.assign({}, state.account, { loggedIn: true, name, email });
      save();
      render();
    },
    'buy-gift'(f) {
      const amount = parseInt(new FormData(f).get('amount'), 10) || 500;
      if (BE) {
        const fd = new FormData(f);
        BE.submit('gift_request', { amount, to: String(fd.get('to') || ''), message: String(fd.get('message') || '') })
          .then(() => { flash = `<p class="notice">Gift card request for ${money(amount)} received. We will call you to take payment and send the code.</p>`; render(); }).catch((e) => toast(e.message));
        return;
      }
      const rnd = (n) => Math.random().toString(36).slice(2, 2 + n).toUpperCase().padEnd(n, 'X');
      const code = 'GC-' + rnd(4) + '-' + rnd(4);
      state.giftCards.unshift({ code, balance: amount, initial: amount, createdAt: today() });
      save();
      flash = `<p class="notice">Gift card created in this demo. Code: <strong>${code}</strong>. Balance ${money(amount)}.</p>`;
      render();
    },
    async 'check-gift'(f) {
      const code = String(new FormData(f).get('code') || '').trim().toUpperCase();
      if (BE) { const bal = await BE.giftBalance(code); flash = bal != null ? `<p class="notice">Balance on ${esc(code)}: ${money(bal)}</p>` : '<p class="notice bad">Gift card not found.</p>'; return render(); }
      const g = state.giftCards.find((x) => x.code === code);
      flash = g ? `<p class="notice">Balance on ${esc(code)}: ${money(g.balance)}</p>` : '<p class="notice bad">Gift card not found.</p>';
      render();
    },
    'b2b-apply'(f) {
      const fd = new FormData(f);
      const company = String(fd.get('company') || '').trim();
      const email = String(fd.get('email') || '').trim();
      if (!company || !email) return toast('Enter the company name and email.');
      if (BE) BE.submit('b2b', { company, email, contact: String(fd.get('contact') || '').trim(), licence: String(fd.get('licence') || '').trim(), volume: String(fd.get('volume') || '') }).catch(() => {});
      state.account = Object.assign({}, state.account, {
        loggedIn: true, name: state.account.name || String(fd.get('contact') || '').trim(), email,
        business: true, pending: true, businessName: company, licence: String(fd.get('licence') || '').trim(),
      });
      save();
      flash = '<p class="notice">Application received. We will review it and contact you soon.</p>';
      render();
    },
    contact(f) {
      const fd = new FormData(f);
      const name = String(fd.get('name') || '').trim();
      const contact = String(fd.get('contact') || '').trim();
      const text = String(fd.get('text') || '').trim();
      if (!name || !contact || !text) return toast('Fill in name, contact and message.');
      if (BE) {
        BE.submit('contact', { name, contact, text }).then(() => { flash = '<p class="notice">Thanks. Your message reached our team. We will reply soon.</p>'; render(); }).catch((e) => toast(e.message));
        return;
      }
      state.chat.push({ sessionId: 'C' + Date.now().toString(36), from: 'customer', text: `${name} (${contact}): ${text}`, at: new Date().toISOString() });
      save();
      flash = '<p class="notice">Thanks. Your message reached the staff inbox. Staff reply in Admin.</p>';
      render();
    },
    chat(f) {
      const fd = new FormData(f);
      const text = String(fd.get('text') || '').trim();
      if (!text) return;
      const sid = chatSession();
      const meta = state.chatMeta[sid] || (state.chatMeta[sid] = { name: '', phone: '', seen: '' });
      const nm = String(fd.get('name') || '').trim(); const ph = String(fd.get('phone') || '').trim();
      if (nm) meta.name = nm; if (ph) meta.phone = ph;
      const first = !state.chat.some((m) => m.sessionId === sid);
      if (BE) {
        const i0 = $('#chat-input'); if (i0) i0.value = '';
        state.chat.push({ sessionId: sid, from: 'customer', text, at: new Date().toISOString() });
        renderChat();
        (async () => {
          try {
            await BE.chatSend(sid, 'customer', text, meta.name, meta.phone);
            if (!state.site.chatOnline) await BE.chatSend(sid, 'bot', botReply(text) + ' Our team will also reply here when we are back online.');
            else if (first) await BE.chatSend(sid, 'bot', 'Thanks! A Relaxo team member will reply here in a few minutes.');
            await BE.chatPull(state, sid); renderChat();
          } catch (e) { toast(e.message); }
        })();
        return;
      }
      state.chat.push({ sessionId: sid, from: 'customer', text, at: new Date().toISOString() });
      if (!state.site.chatOnline) state.chat.push({ sessionId: sid, from: 'bot', text: botReply(text) + ' Our team will also reply here when we are back online.', at: new Date().toISOString() });
      else if (first) state.chat.push({ sessionId: sid, from: 'bot', text: 'Thanks! A Relaxo team member will reply here in a few minutes.', at: new Date().toISOString() });
      const i = $('#chat-input'); if (i) i.value = '';
      save();
      renderChat();
    },
  };

  window.addEventListener('hashchange', () => {
    const m = document.getElementById('menu'); if (m) m.hidden = true;
    closeSheet(true);
    const cp = document.getElementById('cart-pop'); if (cp && /^#\/(cart|checkout)/.test(location.hash)) cp.classList.remove('show');
    if (state.buyNow && location.hash.indexOf('#/checkout') !== 0) { state.buyNow = null; save(); }
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-action]');
    if (!el) return;
    const fn = ACTIONS[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('input', (e) => {
    if (paySheet && e.target.closest && e.target.closest('#paysheet')) { const er = document.querySelector('#paysheet .ps-err'); if (er) er.remove(); paySheet.err = ''; }
  });
  document.addEventListener('input', (e) => {
    const t = e.target; if (!t || !t.form && !t.dataset) return;
    if (t.name === 'geoq') { geoShow(t.form, t.value); if (!window.BD_AREAS) loadAreas().then(() => { if (t.isConnected && document.activeElement === t) geoShow(t.form, t.value); }).catch(() => {}); }
    if (t.dataset.optqty && SEL[t.dataset.optqty]) SEL[t.dataset.optqty].qty = t.value;
    const b = t.closest('.bad'); if (b && t.form) clearFieldErrors(t.form, b);
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.optqty && SEL[t.dataset.optqty]) t.value = optQty(t.dataset.optqty);
    if (t.dataset && 'autosort' in t.dataset) FORMS['shop-filter'](t.form);
    if (t.name === 'rating' && t.closest('.rate')) t.closest('.rate').querySelector('.rate-say').hidden = false, t.closest('.rate').querySelector('.rate-say').textContent = 'Your rating: ' + ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'][+t.value] || '';
    if (t.dataset && t.dataset.geo && t.form && t.form.elements.geoq) { const e2 = t.form.elements; e2.union.value = ''; e2.geoq.value = e2.upazila.value ? geoLabel({ upazila: e2.upazila.value, district: e2.district.value }) : ''; const b = t.form.querySelector('.geo-find.bad'); if (b) clearFieldErrors(t.form, b); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('optsheet')) return closeSheet();
    if (e.key === 'Tab' && document.getElementById('optsheet')) { // keep the keyboard inside the sheet
      const a = [...document.querySelectorAll('#optsheet button:not(:disabled), #optsheet input, #optsheet a:not([tabindex])')]; const first = a[0], last = a[a.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement.classList.contains('osheet-card'))) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    const t = e.target; if (!t || t.name !== 'geoq') return;
    const ul = t.form.querySelector('.geo-list'); const li = [...ul.querySelectorAll('[role=option]')]; let i = li.findIndex((x) => x.getAttribute('aria-selected') === 'true');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!li.length || ul.hidden) return;
      i = (i + (e.key === 'ArrowDown' ? 1 : -1) + li.length) % li.length;
      li.forEach((x, k) => x.setAttribute('aria-selected', String(k === i))); li[i].scrollIntoView({ block: 'nearest' }); t.setAttribute('aria-activedescendant', li[i].id);
    } else if (e.key === 'Enter') { e.preventDefault(); if (!ul.hidden && li.length) geoPick(t.form, li[Math.max(0, i)].dataset.v.split('|')); } else if (e.key === 'Escape') geoShow(t.form, '');
  });
  document.addEventListener('focusin', (e) => { if (e.target.name === 'geoq') { loadAreas().catch(() => {}); if (e.target.value) e.target.select(); } });
  // Left the search without choosing: show the area that is really selected, so the two never disagree.
  document.addEventListener('focusout', (e) => { const t = e.target; if (t.name !== 'geoq') return; setTimeout(() => { if (!t.isConnected || document.activeElement === t || !t.form.elements.upazila.value) return; const e2 = t.form.elements; geoShow(t.form, ''); t.value = geoLabel({ union: e2.union.value, upazila: e2.upazila.value, district: e2.district.value }); }, 300); });
  document.addEventListener('pointerdown', (e) => { document.querySelectorAll('.geo-list:not([hidden])').forEach((ul) => { if (!ul.parentElement.contains(e.target)) { ul.hidden = true; const i = ul.parentElement.querySelector('input'); if (i) i.setAttribute('aria-expanded', 'false'); } }); });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest && e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const fn = FORMS[f.dataset.form];
    if (fn) fn(f);
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t && t.dataset && t.dataset.geo) {
      const f = t.form;
      const div = f.division.value, dist = f.district.value;
      if (t.dataset.geo === 'division') { f.district.innerHTML = geoDistricts(div, ''); f.district.disabled = !div; f.upazila.innerHTML = geoUpazilas('', '', ''); f.upazila.disabled = true; }
      if (t.dataset.geo === 'division' || t.dataset.geo === 'district') {
        if (t.dataset.geo === 'district') { f.upazila.innerHTML = geoUpazilas(div, dist, ''); f.upazila.disabled = !dist; }
        geoZone(f);
      }
    }
    if (t && t.name === 'lp-addon' && lpc) {
      lpc.addons = [...document.querySelectorAll('input[name=lp-addon]:checked')].map((x) => x.value);
      const f = document.getElementById('checkout-form'); if (f) updateSummary(f);
    }
    if (t && t.name === 'variant') {
      const m = (location.hash || '').match(/^#\/product\/([^/?]+)/);
      const p = m && productBySlug(decodeURIComponent(m[1]));
      const v = p && p.variants.find((x) => x.id === t.value);
      const box = document.querySelector('.pdp-img');
      if (p && v && box && !(p.images && p.images.length)) box.innerHTML = artFor(p, v.hex);
    }
  });
  ['input', 'change'].forEach((evt) => document.addEventListener(evt, (e) => {
    const f = e.target.closest && e.target.closest('form[data-form="checkout"]');
    if (f) updateSummary(f);
    if (f && onLanding() && !lpc.started) { lpc.started = true; const ls = landingLines(); track('begin_checkout', { items: ls.reduce((a, x) => a + x.l.qty, 0), value: ls.reduce((a, x) => a + x.total, 0) }); }
  }));
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; render(); });
  window.addEventListener('appinstalled', () => { deferredInstall = null; render(); });

  /* Live updates: another tab (for example staff admin) changed the data. The live store uses a server
     connection (WebSocket) for this; the demo uses the browser's storage event between tabs. */
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try { state = migrate(JSON.parse(e.newValue)); } catch (err) { return; }
    const h = location.hash || '#/';
    if (h.indexOf('#/admin') === 0) { if (window.RELAXO_ADMIN && window.RELAXO_ADMIN.onLiveUpdate) window.RELAXO_ADMIN.onLiveUpdate(); return; }
    const active = document.activeElement;
    if (active && active.closest && active.closest('#app form')) { renderChat(); return; }
    renderChat();
  });

  window.RELAXO = {
    get state() { return state; },
    get CATEGORIES() { return state.categories; },
    DEFAULT_SLIDES, defaultSite, art,
    money, esc, today, track, save, render, toast, replaceState, reset: () => replaceState(R.seed()),
    productById, stockOf, vPrice, vWas, priceSpan, itemInfo, itemOpts, computeTotals, queueEmail, fireWebhook, isBusiness, returnPolicyDraft, defaultSettings,
    shopProducts, bestSellers, newArrivals, popularProducts, imgUrl, smallUrl, reviewShots, shotUrl,
    FT, FEATURE_DEFAULTS, LP_SECTIONS, landingBySlug, get serverV() { return serverV; },
    BE, storeImage: (src, folder) => (BE && BE.role ? BE.storeImage(src, folder) : Promise.resolve(src)),
    setState: (s) => { state = s; },
    setFlash(h) { flash = h; },
  };

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  }
  async function boot() {
    if (ADMIN_PAGE && !location.hash) history.replaceState(null, '', location.pathname + location.search + '#/admin');
    visit.start();
    captureSource();
    if (BE) {
      // Show the shop at once from what this phone saved last time; refresh from the server in the background.
      let inline = null, age = 1e9, ver = 0; // the shop data that came inside the page itself (functions/index.js)
      try { const t = document.getElementById('shop-data'); if (t) { inline = JSON.parse(t.textContent); age = Number(t.dataset.age) || 0; ver = Number(t.dataset.v) || 0; } } catch (e) { inline = null; }
      if (inline && inline.products) { BE.usePublic(state, inline); migrate(state); } else inline = null;
      const cached = !!state.fromServer && (location.hash || '').indexOf('#/admin') !== 0;
      if (cached) { render(); bootShown = true; } else skeleton();
      try { serverV = Number(localStorage.getItem('relaxo-serverv')) || 0; } catch (e) { serverV = 0; }
      const know = (v) => { serverV = v; try { localStorage.setItem('relaxo-serverv', String(v)); } catch (e) { /* ignore */ } };
      if (inline && ver) know(ver); else if (BE.version) BE.version().then(know).catch(() => {});
      const before = cached ? JSON.stringify([state.products, state.site, state.categories, state.settings, state.landings, state.coupons]) : '';
      let staff = false; try { staff = localStorage.getItem('relaxo-staff') === '1'; } catch (e) { /* ignore */ }
      const fresh = inline && age < 60 && !staff; // under a minute old: no need to ask again (the server checks every order anyway)
      if (inline && !fresh && /^(#\/?(\?.*)?)?$/.test(location.hash)) await new Promise((r) => afterLoad(r, 1500));
      if (!fresh) try { await BE.loadPublic(state); } catch (e) { console.warn('Could not load the shop data', e); }
      migrate(state);
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
      if (cached) {
        const changed = before !== JSON.stringify([state.products, state.site, state.categories, state.settings, state.landings, state.coupons]);
        const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
        if (changed && !typing) { const y = window.scrollY; render(); window.scrollTo(0, y); }
      }
      try { await BE.restoreSession(state); } catch (e) { console.warn(e); }
      sessionChecked = true;
      if (/^#\/invoice\//.test(location.hash) && bootShown) render();
      // live chat for customers: check for replies
      setInterval(() => {
        if ((location.hash || '').indexOf('#/admin') === 0) return;
        const sid = chatSession();
        if (!chatOpen && !state.chat.some((m) => m.sessionId === sid)) return;
        BE.chatPull(state, sid).then((n) => { if (n) renderChat(); }).catch(() => {});
      }, chatOpen ? 4000 : 6000);
      // admin: refresh orders, chats and forms
      setInterval(() => {
        if ((location.hash || '').indexOf('#/admin') !== 0 || !BE.role) return;
        Promise.all([BE.pullAdmin(state), BE.pullShop ? BE.pullShop(state) : false]).then(([changed, shop]) => {
          if (shop && window.RELAXO_ADMIN && window.RELAXO_ADMIN.onShopUpdate) window.RELAXO_ADMIN.onShopUpdate();
          if (changed && window.RELAXO_ADMIN && window.RELAXO_ADMIN.onLiveUpdate) window.RELAXO_ADMIN.onLiveUpdate();
        }).catch(() => {});
      }, 8000);
      // coming back to a tab that sat in the background: catch up straight away
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || (location.hash || '').indexOf('#/admin') !== 0 || !BE.role || !BE.pullShop) return;
        BE.pullShop(state).then((shop) => { if (shop && window.RELAXO_ADMIN && window.RELAXO_ADMIN.onShopUpdate) window.RELAXO_ADMIN.onShopUpdate(); }).catch(() => {});
      });
    }
    if (!bootShown) render();
  }
  let bootShown = false;
  /* First visit only: the page frame with soft grey blocks while the shop data arrives (never the sample products). */
  function skeleton() {
    if (!document.documentElement.classList.contains('deep') && document.querySelector('#header .head') && !ADMIN_PAGE) return; // home: the page already shows its first screen
    document.documentElement.classList.remove('deep');
    if ((location.hash || '').indexOf('#/admin') === 0) { $('#app').innerHTML = '<p class="loading">Loading…</p>'; return; }
    $('#header').innerHTML = `<div class="sk-head"><span class="sk sk-ico"></span><img src="/logo-wide.png" alt="Relaxo Bean Bag" width="120" height="94"><span class="sk sk-ico"></span></div>`;
    $('#app').innerHTML = `<div class="sk sk-hero"></div><div class="sk sk-line w40"></div><div class="sk-row">${'<div class="sk sk-tile"></div>'.repeat(4)}</div><div class="sk sk-line w40"></div><div class="sk-grid">${'<div><div class="sk sk-card"></div><div class="sk sk-line"></div><div class="sk sk-line w60"></div></div>'.repeat(4)}</div>`;
  }
  window.RELAXO_SYNC_STATUS = (s, msg) => { if (s === 'error') toast('Not saved to the server: ' + msg); };
  if (document.readyState === 'loading' || (ADMIN_PAGE && !window.RELAXO_ADMIN)) document.addEventListener('DOMContentLoaded', boot); else boot();
})();
