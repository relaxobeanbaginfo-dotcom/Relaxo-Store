/* Relaxo admin: Facebook ad tools.
   Landing page builder, Pixel and Conversions API, ad results, incomplete orders,
   feature switches, fake-order check, and real Steadfast booking.
   Loaded before admin.js, which calls init() with its helpers. */
(function () {
  'use strict';
  let A = null; // helpers from admin.js
  const S = () => A.S();
  const ST = () => A.ST();
  const esc = (s) => A.esc(s);
  const money = (n) => A.money(n);
  const RL = () => window.RELAXO;
  const BE = () => A.BEa();
  const FT = () => RL().FT();

  const slugify = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  const p10 = (x) => String(x || '').replace(/[^0-9]/g, '').slice(-10);
  const ago = (iso) => {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4);
    if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
    const h = Math.round(m / 60); if (h < 24) return h + ' h ago';
    return Math.round(h / 24) + ' days ago';
  };
  const SITE = () => location.origin;
  const adLink = (L) => `${SITE()}/l/${L.slug}`;
  const utmLink = (L) => `${adLink(L)}?utm_source=facebook&utm_medium=paid&utm_campaign=${encodeURIComponent(L.slug)}`;
  const landings = () => (Array.isArray(S().landings) ? S().landings : (S().landings = []));
  const SEC_LABEL = { hero: 'Top: photo, headline, price, button', countdown: 'Countdown timer', video: 'Video', benefits: 'Benefits list', gallery: 'More photos', reviews: 'Customer reviews', guarantee: 'Our promise', faq: 'Questions and answers', order: 'Order form' };
  const THEMES = [['classic', 'Relaxo (store colours)'], ['offer', 'Big offer (red and yellow)'], ['dark', 'Premium dark']];

  /* ---------- fake-order check ---------- */
  function riskOf(o) {
    const mine = S().orders.filter((x) => x.id !== o.id && p10(x.customer && x.customer.phone) === p10(o.customer && o.customer.phone));
    const delivered = mine.filter((x) => x.status === 'Delivered').length;
    const cancelled = mine.filter((x) => x.status === 'Cancelled').length;
    const returned = mine.filter((x) => x.returnedByCourier).length;
    const recent = mine.filter((x) => x.status === 'Placed' && Math.abs(new Date(x.createdAt).getTime() - new Date(o.createdAt).getTime()) <= 864e5).length;
    if (recent >= 2) return { lvl: 'high', text: `${recent + 1} orders in one day` };
    if (!mine.length) return { lvl: 'new', text: 'New customer' };
    if (cancelled + returned >= 2 && cancelled + returned > delivered) return { lvl: 'high', text: `Risky: ${cancelled} cancelled, ${delivered} delivered` };
    if (cancelled + returned >= 1) return { lvl: 'mid', text: `Check: ${cancelled} cancelled, ${delivered} delivered` };
    if (delivered) return { lvl: 'ok', text: `Trusted: ${delivered} delivered` };
    return { lvl: 'new', text: `${mine.length} earlier order(s), none delivered yet` };
  }
  const SRC_NAME = (src) => (!src ? '' : /^(facebook|fb|ig|instagram|meta)$/i.test(src.source || '') ? 'Facebook ad' : src.source || '');
  function orderExtras(o) {
    const bits = [];
    if (FT().fraud) { const r = riskOf(o); bits.push(`<span class="risk risk-${r.lvl}">${esc(r.text)}</span>`); }
    const sn = SRC_NAME(o.source);
    if (o.landing || sn) {
      const L = o.landing && landings().find((x) => x.slug === o.landing);
      bits.push(`<span class="srctag">${esc(sn || 'Ad')}${o.landing ? ' · ' + esc(L ? (L.headline || L.slug) : o.landing) : ''}${o.source && o.source.campaign && o.source.campaign !== o.landing ? ' · ' + esc(o.source.campaign) : ''}</span>`);
    }
    return (bits.length ? `<p class="obadges">${bits.join('')}</p>` : '') + (o.note ? `<p class="small"><strong>Customer note:</strong> ${esc(o.note)}</p>` : '');
  }

  /* ---------- Steadfast ---------- */
  function courierLine(o) {
    const c = o.courier;
    if (!c) return '';
    if (c.state === 'sending') return '<p class="small low">Steadfast: booking… <button class="link small" data-a="sf-sync">Check now</button></p>';
    if (c.state === 'failed') return `<p class="small low">Steadfast booking failed: ${esc(c.error || '')} <button class="link small" data-a="send-steadfast" data-id="${esc(o.id)}">Try again</button></p>`;
    const st = c.status ? ` · ${esc(String(c.status).replace(/_/g, ' '))}` : '';
    return `<p class="small">Steadfast · consignment ${esc(c.consignmentId || '')} · tracking ${c.tracking ? `<a href="https://steadfast.com.bd/t/${encodeURIComponent(c.tracking)}" target="_blank" rel="noopener">${esc(c.tracking)}</a>` : ''}${st}${c.cod != null ? ' · collect ' + money(c.cod) : ''}</p>
      ${o.returnedByCourier && !o.restocked ? `<p class="small low">Parcel returned by the courier. <button class="link small" data-a="restock" data-id="${esc(o.id)}">Add the items back to stock</button></p>` : ''}`;
  }
  let sfSyncing = false;
  async function sfSync(quiet) {
    const be = BE(); if (!be || sfSyncing) return;
    sfSyncing = true;
    try {
      const n = await be.steadfastSync();
      if (n) { await be.pullAdmin(S()); if (!quiet) A.setFlash(`<p class="notice">Courier updates: ${n} order(s) changed.</p>`); }
      else if (!quiet) A.setFlash('<p class="notice">No new courier updates yet. Steadfast can take a minute, try again shortly.</p>');
    } catch (e) { if (!quiet) A.setFlash(`<p class="notice bad">${esc(e.message)}</p>`); }
    sfSyncing = false;
    if (/#\/admin\/orders/.test(location.hash)) RL().render();
  }
  function ordersTop() {
    const sf = ST().steadfast || {};
    if (!sf.on || !sf.connected) return '';
    return `<div class="row wrap otools"><button class="btn ghost small" data-a="sf-check">Update delivery status from Steadfast</button><span class="small muted">Delivered and returned parcels update the order status by themselves.</span></div>`;
  }

  /* ---------- landing pages: list ---------- */
  let statCache = null; let statLoading = false;
  function viewsFor(slug) {
    if (!BE()) { const v = (S().landingViews || {})[slug] || 0; return { total: v, week: v }; }
    if (!statCache || statCache.error) return null;
    const rows = statCache.filter((r) => r.slug === slug);
    const wk = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    return { total: rows.reduce((a, r) => a + r.views, 0), week: rows.filter((r) => r.day >= wk).reduce((a, r) => a + r.views, 0) };
  }
  function loadStats() {
    if (!BE() || statLoading) return;
    statLoading = true;
    BE().landingStats().then((r) => { statCache = r; }).catch((e) => { statCache = { error: e.message }; })
      .then(() => { statLoading = false; if (/#\/admin\/landings\/?$|#\/admin\/fbads/.test(location.hash)) RL().render(); });
  }
  function needsV6Note() {
    if (!BE() || RL().serverV >= 6) return '';
    return `<p class="notice bad">One step left: the database needs the v6 update. Until then landing pages show the normal price, and incomplete orders, views and Steadfast booking stay off. Supabase → SQL Editor → paste <code>supabase/v6_growth.sql</code> → Run.</p>`;
  }
  function landingsList() {
    if (BE() && !statCache && !statLoading) loadStats();
    const list = landings();
    const card = (L) => {
      const p = RL().productById(L.productId);
      const ords = S().orders.filter((o) => o.landing === L.slug);
      const good = ords.filter((o) => o.status !== 'Cancelled');
      const v = viewsFor(L.slug);
      const conv = v && v.total ? ((ords.length / v.total) * 100).toFixed(1) + '%' : '–';
      return `<li class="acard lp-card">
        <div class="ohead"><strong>${esc(L.headline || L.slug)}</strong><span class="pill ${L.active === false ? 'off' : 'on'}">${L.active === false ? 'Off' : 'Live'}</span></div>
        <p class="small muted">${esc(p ? p.name : 'Product missing')}${Number(L.offerPrice) > 0 && p ? ` · offer ${money(L.offerPrice)} (was ${money(p.price)})` : ''}</p>
        <p class="lp-link"><code>${esc(adLink(L).replace(/^https?:\/\//, ''))}</code> <button class="link small" data-a="copy" data-text="${esc(utmLink(L))}">Copy ad link</button></p>
        <div class="lp-stats"><span><b>${v ? v.total : '…'}</b>views</span><span><b>${ords.length}</b>orders</span><span><b>${money(good.reduce((a, o) => a + o.total, 0))}</b>sales</span><span><b>${conv}</b>order rate</span></div>
        <div class="row wrap">
          <a class="btn small" href="#/admin/landings/${esc(L.id)}">Edit</a>
          <a class="btn ghost small" href="#/l/${esc(L.slug)}" target="_blank" rel="noopener">Open</a>
          <button class="btn ghost small" data-a="lp-toggle" data-id="${esc(L.id)}">${L.active === false ? 'Turn on' : 'Turn off'}</button>
          <button class="btn ghost small" data-a="lp-dup" data-id="${esc(L.id)}">Duplicate</button>
          <button class="btn ghost small danger" data-a="lp-del" data-id="${esc(L.id)}">Delete</button>
        </div></li>`;
    };
    return `<div class="ahead"><h1>Landing pages</h1><a class="btn small" href="#/admin/landings/new">+ New landing page</a></div>
      <p class="help">A landing page is one page for one Facebook ad: product photos, offer price, benefits, reviews and the order form on the same page. The buyer orders without opening the cart. Paste the ad link into your Facebook ad's "Website URL".</p>
      ${needsV6Note()}
      ${!FT().landing ? '<p class="notice bad">Landing pages are switched off in <a href="#/admin/features">Features on/off</a>. Visitors see "offer not running".</p>' : ''}
      ${statCache && statCache.error && statCache.error !== 'NEEDS_V6' ? `<p class="notice bad">${esc(statCache.error)}</p>` : ''}
      <ul class="olist">${list.map(card).join('') || '<li class="muted acard">No landing pages yet. Tap "+ New landing page", choose a product, and the page is filled in for you.</li>'}</ul>
      <details class="acard more"><summary><strong>Tips for Facebook ads</strong></summary>
        <ul class="small">
          <li>Use the <strong>Copy ad link</strong> button: the link already says the visitor came from Facebook, so the order shows "Facebook ad" in Orders and in <a href="#/admin/fbads">Pixel and ad results</a>.</li>
          <li>In Ads Manager, under <em>URL parameters</em>, you can paste <code>utm_source=facebook&amp;utm_medium=paid&amp;utm_campaign={{campaign.name}}&amp;utm_content={{ad.name}}</code> to see each campaign and ad separately.</li>
          <li>Make one page per offer. Duplicate a page to test a different headline or price, then keep the one with the better order rate.</li>
          <li>Short headline, real photos, price with the old price crossed out, 3 to 6 benefits, and real customer reviews work best.</li>
        </ul></details>`;
  }

  /* ---------- landing pages: editor ---------- */
  let lpEdit = null; // working copy while editing { ...landing, images, reviewImages }
  const BN_DEFAULTS = (p) => ({
    benefits: (String(p.description || '').split(/(?<=[.!?।])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length > 3).slice(0, 5)).concat(p.description ? [] : ['প্রিমিয়াম মানের কাপড়, দীর্ঘদিন টেকসই', 'বসলে শরীরের আকারে মিশে যায়, খুব আরামদায়ক', 'কভার খুলে ধোয়া যায়', 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি']),
    faq: [
      { q: 'ডেলিভারি পেতে কতদিন লাগবে?', a: 'ঢাকার ভিতরে ১-২ দিন, ঢাকার বাইরে ২-৩ দিন।' },
      { q: 'অগ্রিম টাকা দিতে হবে?', a: 'না। পণ্য হাতে পেয়ে, দেখে নিয়ে টাকা দেবেন।' },
      { q: 'পণ্যে সমস্যা থাকলে কী করব?', a: 'ডেলিভারির দিনই ছবি সহ জানান, আমরা বদলে দেব।' },
    ],
    guarantee: 'ডেলিভারির সময় পণ্য দেখে নিয়ে টাকা দিন। ভুল বা ত্রুটিপূর্ণ পণ্য পেলে আমরা বিনা খরচে বদলে দেব।',
  });
  function newLanding(p) {
    const d = BN_DEFAULTS(p);
    const base = slugify(p.slug || p.name) || 'offer';
    let slug = base; let i = 2; while (landings().some((x) => x.slug === slug)) slug = base + '-' + i++;
    return {
      id: 'L' + Date.now().toString(36), slug, active: true, productId: p.id, offerPrice: p.compareAt && p.compareAt > p.price ? 0 : 0,
      lang: 'bn', theme: 'classic', minimal: true, freeDelivery: false, maxQty: 10, showWhatsapp: true, autoReviews: true,
      headline: p.name, subheadline: '', badge: '', stockNote: '', cta: '', formTitle: '',
      images: [], videoUrl: '', benefitsTitle: '', benefits: d.benefits, countdown: { mode: 'evergreen', hours: 24, end: '' },
      reviewImages: [], testimonials: [], guarantee: d.guarantee, faq: d.faq, addons: [],
      sections: RL().LP_SECTIONS.slice(), hidden: [], createdAt: new Date().toISOString(),
    };
  }
  const prodOptions = (cur, blank) => (blank ? `<option value="">${blank}</option>` : '') + S().products.map((p) => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)} · ${money(p.price)}</option>`).join('');
  function landingNew() {
    return `<p><a href="#/admin/landings">← Landing pages</a></p><h1>New landing page</h1>
      <form class="stack acard" data-aform="lp-create" style="max-width:560px">
        <label>Which product is this ad for? <select name="productId" required>${prodOptions('', 'Choose a product')}</select></label>
        <p class="help">The page is filled in from the product: photos, name, price, benefits from the description, Bangla questions and answers, and a 24-hour countdown. You can change everything on the next screen.</p>
        <button class="btn">Create the page</button>
      </form>`;
  }
  function imgStrip(list, kind) {
    return `<div class="lp-imgs">${list.map((src, i) => `<figure><img src="${esc(src)}" alt=""><figcaption>
      ${i ? `<button type="button" class="link small" data-a="lp-img-first" data-k="${kind}" data-i="${i}">Make first</button>` : '<span class="small">First</span>'}
      <button type="button" class="link small danger" data-a="lp-img-del" data-k="${kind}" data-i="${i}">Remove</button></figcaption></figure>`).join('')}
      <label class="lp-add-img">+ Add photos<input type="file" accept="image/*" multiple data-a-change="lp-img-add" data-k="${kind}" hidden></label></div>`;
  }
  function landingEditor(id) {
    if (id === 'new') return landingNew();
    const L0 = landings().find((x) => x.id === id);
    if (!L0) return '<p class="notice bad">That landing page does not exist.</p><p><a href="#/admin/landings">← Landing pages</a></p>';
    if (!lpEdit || lpEdit.id !== id) lpEdit = JSON.parse(JSON.stringify(L0));
    const L = lpEdit;
    const p = RL().productById(L.productId);
    const c = L.countdown || {};
    const order = (L.sections && L.sections.length ? L.sections : RL().LP_SECTIONS).slice();
    RL().LP_SECTIONS.forEach((k) => { if (!order.includes(k)) order.push(k); });
    const addons = (L.addons || []).concat([{}, {}, {}]).slice(0, 3);
    const on = (n, v, label, help) => `<label class="check"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}> <span>${label}${help ? `<br><span class="help">${help}</span>` : ''}</span></label>`;
    return `<p><a href="#/admin/landings">← Landing pages</a></p>
      <div class="ahead"><h1>Edit landing page</h1><a class="btn ghost small" href="#/l/${esc(L0.slug)}" target="_blank" rel="noopener">Open page</a></div>
      ${needsV6Note()}
      <form class="stack lp-editor" data-aform="lp-save" data-id="${esc(L.id)}" novalidate>
        <section class="acard"><h2>1. Basics</h2>
          <label>Product <select name="productId" required>${prodOptions(L.productId)}</select></label>
          <div class="two-col">
            <label>Offer price (৳) <input name="offerPrice" type="number" min="0" inputmode="numeric" value="${Number(L.offerPrice) || ''}" placeholder="${p ? 'Regular ' + p.price : ''}"></label>
            <label>Most one buyer can order <input name="maxQty" type="number" min="1" max="99" inputmode="numeric" value="${Number(L.maxQty) || 10}"></label>
          </div>
          <p class="help">Leave the offer price empty to sell at the product's normal price. The old price is shown crossed out next to the offer price.</p>
          <label>Page link <span class="lp-slug"><span>${esc(SITE().replace(/^https?:\/\//, ''))}/l/</span><input name="slug" required pattern="[a-z0-9-]+" value="${esc(L.slug)}"></span></label>
          <p class="help">Small English letters, numbers and dashes only. Changing it breaks ads that use the old link.</p>
          <div class="two-col">
            <label>Page language <select name="lang"><option value="bn" ${L.lang !== 'en' ? 'selected' : ''}>Bangla</option><option value="en" ${L.lang === 'en' ? 'selected' : ''}>English</option></select></label>
            <label>Look <select name="theme">${THEMES.map(([k, l]) => `<option value="${k}" ${k === (L.theme || 'classic') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          </div>
          ${on('active', L.active !== false, '<strong>Page is live</strong>', 'Turn off when the offer ends. Visitors then see "offer not running" with a link to the shop.')}
          ${on('freeDelivery', L.freeDelivery, 'Free delivery on this page')}
          ${on('minimal', L.minimal !== false, 'Simple header (logo and phone only)', 'Hides the shop menu, so ad visitors focus on ordering.')}
          ${on('showWhatsapp', L.showWhatsapp !== false, 'Show "Order on WhatsApp" button')}
        </section>

        <section class="acard"><h2>2. Top of the page</h2>
          <label>Headline <input name="headline" maxlength="120" value="${esc(L.headline || '')}" placeholder="${esc(p ? p.name : '')}"></label>
          <label>Short line under the headline <textarea name="subheadline" rows="2" maxlength="300">${esc(L.subheadline || '')}</textarea></label>
          <div class="two-col">
            <label>Badge on the photo <input name="badge" maxlength="30" value="${esc(L.badge || '')}" placeholder="For example ৩০% ছাড়"></label>
            <label>Button text <input name="cta" maxlength="40" value="${esc(L.cta || '')}" placeholder="${L.lang === 'en' ? 'Order now' : 'অর্ডার করুন'}"></label>
          </div>
          <label>Stock line <input name="stockNote" maxlength="80" value="${esc(L.stockNote || '')}" placeholder="Empty = shows 'only X left' when stock is 10 or less"></label>
          <h3>Photos</h3>
          <p class="help">The first photo is the big one at the top. Empty = the product's own photos.</p>
          ${imgStrip(L.images || [], 'images')}
          <label>Video link (YouTube or Facebook, optional) <input name="videoUrl" value="${esc(L.videoUrl || '')}" placeholder="https://www.youtube.com/watch?v=…"></label>
        </section>

        <section class="acard"><h2>3. Benefits and promise</h2>
          <label>Benefits title <input name="benefitsTitle" maxlength="80" value="${esc(L.benefitsTitle || '')}" placeholder="${L.lang === 'en' ? 'Why you will love it' : 'কেন এটি নেবেন'}"></label>
          <label>Benefits (one per line) <textarea name="benefits" rows="6">${esc((L.benefits || []).join('\n'))}</textarea></label>
          <label>Our promise <textarea name="guarantee" rows="3">${esc(L.guarantee || '')}</textarea></label>
        </section>

        <section class="acard"><h2>4. Countdown timer</h2>
          <label>Timer <select name="cdMode"><option value="off" ${!c.mode || c.mode === 'off' ? 'selected' : ''}>No timer</option><option value="evergreen" ${c.mode === 'evergreen' ? 'selected' : ''}>Each visitor gets a fixed time</option><option value="date" ${c.mode === 'date' ? 'selected' : ''}>Ends on a date</option></select></label>
          <div class="two-col">
            <label>Hours for each visitor <input name="cdHours" type="number" min="1" max="240" value="${Number(c.hours) || 24}"></label>
            <label>Ends on <input name="cdEnd" type="datetime-local" value="${esc(c.end || '')}"></label>
          </div>
        </section>

        <section class="acard"><h2>5. Reviews</h2>
          ${on('autoReviews', L.autoReviews !== false, "Show this product's approved reviews")}
          <h3>Review screenshots</h3>
          <p class="help">Screenshots of real customer messages or comments work very well.</p>
          ${imgStrip(L.reviewImages || [], 'reviewImages')}
          <label>Written reviews (one per line: Name | review | stars) <textarea name="testimonials" rows="4" placeholder="রাকিব, মিরপুর | খুবই আরামদায়ক, কাপড়ের মান অনেক ভালো | 5">${esc((L.testimonials || []).map((t) => [t.name || '', t.text || '', t.rating || 5].join(' | ')).join('\n'))}</textarea></label>
          <p class="help">Only add reviews real customers gave you.</p>
        </section>

        <section class="acard"><h2>6. Questions and answers</h2>
          <label>One per line: Question | Answer <textarea name="faq" rows="5">${esc((L.faq || []).map((x) => `${x.q} | ${x.a || ''}`).join('\n'))}</textarea></label>
        </section>

        <section class="acard"><h2>7. Add-ons (bigger orders)</h2>
          <p class="help">Small extras the buyer can tick in the order form, like a spare cover or refill, at a special price.</p>
          ${addons.map((a, i) => `<div class="addon-row"><label>Product <select name="addon-${i}">${prodOptions(a.productId, 'None')}</select></label><label>Special price (৳) <input name="addonPrice-${i}" type="number" min="0" inputmode="numeric" value="${Number(a.price) || ''}"></label><label>Short note <input name="addonNote-${i}" maxlength="60" value="${esc(a.note || '')}"></label></div>`).join('')}
        </section>

        <section class="acard"><h2>8. Order form</h2>
          <label>Form title <input name="formTitle" maxlength="100" value="${esc(L.formTitle || '')}" placeholder="${L.lang === 'en' ? 'Fill in the form to order' : 'অর্ডার করতে নিচের ফর্মটি পূরণ করুন'}"></label>
          <p class="help">The form asks for name, mobile, address and delivery area. Delivery charges and payment methods come from <a href="#/admin/settings">Store settings</a>.</p>
        </section>

        <section class="acard"><h2>9. Page sections</h2>
          <p class="help">Untick to hide a section. Use the arrows to change the order.</p>
          <ul class="lp-secs">${order.map((k) => `<li data-k="${k}"><label class="check"><input type="checkbox" name="show-${k}" ${!(L.hidden || []).includes(k) ? 'checked' : ''} ${k === 'order' ? 'disabled checked' : ''}> ${SEC_LABEL[k]}</label><span><button type="button" class="btn ghost small" data-a="lp-sec-move" data-d="-1" aria-label="Move up">↑</button><button type="button" class="btn ghost small" data-a="lp-sec-move" data-d="1" aria-label="Move down">↓</button></span></li>`).join('')}</ul>
        </section>

        <div class="savebar"><button class="btn">Save landing page</button><a class="btn ghost" href="#/admin/landings">Cancel</a></div>
      </form>`;
  }
  function readLanding(f, L) {
    const fd = new FormData(f);
    const str = (k, n) => String(fd.get(k) || '').trim().slice(0, n || 300);
    const lines = (k) => String(fd.get(k) || '').split('\n').map((x) => x.trim()).filter(Boolean);
    L.productId = str('productId');
    L.offerPrice = Math.max(0, Math.round(parseFloat(fd.get('offerPrice')) || 0));
    L.maxQty = Math.max(1, Math.min(99, parseInt(fd.get('maxQty'), 10) || 10));
    L.slug = slugify(str('slug')) || L.slug;
    L.lang = fd.get('lang') === 'en' ? 'en' : 'bn';
    L.theme = str('theme') || 'classic';
    L.active = fd.has('active'); L.freeDelivery = fd.has('freeDelivery'); L.minimal = fd.has('minimal'); L.showWhatsapp = fd.has('showWhatsapp'); L.autoReviews = fd.has('autoReviews');
    ['headline', 'subheadline', 'badge', 'cta', 'stockNote', 'videoUrl', 'benefitsTitle', 'formTitle'].forEach((k) => { L[k] = str(k, k === 'videoUrl' ? 500 : 300); });
    L.guarantee = str('guarantee', 1000);
    L.benefits = lines('benefits').slice(0, 12);
    L.countdown = { mode: str('cdMode') || 'off', hours: Math.max(1, Math.min(240, parseInt(fd.get('cdHours'), 10) || 24)), end: str('cdEnd') };
    L.testimonials = lines('testimonials').slice(0, 20).map((ln) => { const [a, b, c] = ln.split('|').map((x) => x.trim()); return b ? { name: a, text: b, rating: Math.max(1, Math.min(5, parseInt(c, 10) || 5)) } : { name: '', text: a, rating: 5 }; });
    L.faq = lines('faq').slice(0, 15).map((ln) => { const i = ln.indexOf('|'); return i > 0 ? { q: ln.slice(0, i).trim(), a: ln.slice(i + 1).trim() } : { q: ln, a: '' }; });
    L.addons = [0, 1, 2].map((i) => ({ productId: str('addon-' + i), price: Math.max(0, Math.round(parseFloat(fd.get('addonPrice-' + i)) || 0)), note: str('addonNote-' + i, 60) })).filter((a) => a.productId && a.productId !== L.productId);
    L.sections = [...f.querySelectorAll('.lp-secs li')].map((li) => li.dataset.k);
    L.hidden = L.sections.filter((k) => k !== 'order' && !fd.has('show-' + k));
    L.updatedAt = new Date().toISOString();
    return L;
  }
  async function uploadAll(list) {
    const out = [];
    for (const src of list) out.push(/^data:/.test(src) ? await RL().storeImage(src, 'landing') : src);
    return out;
  }

  /* ---------- Facebook: Pixel, Conversions API, ad results ---------- */
  let fbCfg = null; let fbLoading = false;
  function loadFb() {
    if (!BE() || fbLoading || !['Owner', 'Manager'].includes(A.role())) return;
    fbLoading = true;
    Promise.all([BE().alertSettings(), BE().alertRecent().catch(() => [])])
      .then(([cfg, log]) => { fbCfg = { cfg, log: log.filter((l) => l.channel === 'facebook' || /^Facebook/.test(l.note || '')) }; })
      .catch((e) => { fbCfg = { error: e.message }; })
      .then(() => { fbLoading = false; if (/#\/admin\/fbads/.test(location.hash)) RL().render(); });
  }
  function report(days) {
    const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    const rows = {};
    S().orders.filter((o) => o.createdAt >= since && o.channel !== 'POS').forEach((o) => {
      const sn = SRC_NAME(o.source) || (o.landing ? 'Landing page' : 'Website (no ad)');
      const k = sn + ' | ' + ((o.source && o.source.campaign) || o.landing || '–');
      const r = rows[k] || (rows[k] = { src: sn, camp: (o.source && o.source.campaign) || o.landing || '–', n: 0, ok: 0, cancel: 0, sales: 0 });
      r.n++; if (o.status === 'Cancelled') r.cancel++; else { r.ok++; r.sales += o.total; }
    });
    return Object.values(rows).sort((a, b) => b.sales - a.sales);
  }
  function fbView() {
    const px = ST().pixel || { on: false, id: '' };
    const owner = ['Owner', 'Manager'].includes(A.role());
    if (BE() && owner && !fbCfg && !fbLoading) loadFb();
    if (BE() && !statCache && !statLoading) loadStats();
    const c = (fbCfg && fbCfg.cfg) || {};
    const rep = report(30);
    const tot = rep.reduce((a, r) => ({ n: a.n + r.n, sales: a.sales + r.sales }), { n: 0, sales: 0 });
    const fbN = rep.filter((r) => r.src === 'Facebook ad').reduce((a, r) => a + r.n, 0);
    return `<h1>Pixel and ad results</h1>
      <p class="help">Connect your Facebook Pixel so Facebook learns who buys and shows your ads to more people like them. Then see which ads and landing pages bring orders.</p>
      ${needsV6Note()}
      <section class="acard"><h2>Results, last 30 days</h2>
        <div class="kpis">${A.kpi('Orders', tot.n)}${A.kpi('From Facebook ads', fbN)}${A.kpi('Sales (not cancelled)', money(tot.sales))}</div>
        ${rep.length ? `<div class="tscroll"><table><thead><tr><th scope="col">Came from</th><th scope="col">Campaign or page</th><th scope="col">Orders</th><th scope="col">Cancelled</th><th scope="col">Sales</th></tr></thead><tbody>
        ${rep.map((r) => `<tr><td>${esc(r.src)}</td><td>${esc(r.camp)}</td><td>${r.n}</td><td>${r.cancel ? `${r.cancel} (${Math.round((r.cancel / r.n) * 100)}%)` : '0'}</td><td>${money(r.sales)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No orders in the last 30 days yet.</p>'}
        <p class="help">Orders count as "Facebook ad" when the visitor came from your ad link in the past 7 days.</p>
      </section>

      <form class="acard stack" data-aform="pixel-save">
        <h2>Facebook Pixel</h2>
        <label class="check"><input type="checkbox" name="on" ${px.on ? 'checked' : ''}> Turn on the Pixel</label>
        <label>Pixel ID (dataset ID) <input name="id" inputmode="numeric" value="${esc(px.id || '')}" placeholder="15 or 16 digits, for example 1234567890123456"></label>
        <p class="help">Sends ViewContent, AddToCart, InitiateCheckout, Purchase and Search. Each Purchase carries the order number, so Facebook does not count an order twice.</p>
        <details class="more"><summary>Where to find the Pixel ID</summary><ol class="small">
          <li>Open <a href="https://business.facebook.com/events_manager2" target="_blank" rel="noopener">Events Manager</a> with the Facebook account that runs your page's ads.</li>
          <li>Click <strong>Connect data sources</strong> → <strong>Web</strong> → give it a name (for example Relaxo website) → Create.</li>
          <li>Choose <strong>Set up manually</strong> is not needed: just copy the number shown as the <strong>Dataset ID / Pixel ID</strong> and paste it here.</li>
        </ol></details>
        <button class="btn small">Save Pixel</button>
      </form>

      ${!BE() ? '<p class="notice">The Conversions API works on the live site.</p>' : !owner ? '' : !fbCfg ? '<p class="loading">Loading…</p>' : fbCfg.error ? `<p class="notice bad">${esc(fbCfg.error)}</p>` : `<form class="acard stack" data-aform="capi-save" autocomplete="off">
        <h2>Conversions API (recommended)</h2>
        <p class="help">Many phones and browsers block the Pixel. With this on, our server also tells Facebook about each order, so far fewer sales go missing. Free.</p>
        <label class="check"><input type="checkbox" name="capi_on" ${c.capi_on ? 'checked' : ''}> Send every order to Facebook from the server</label>
        <label>Access token <input name="capi_token" type="password" autocomplete="off" placeholder="${c.capi_token ? 'Saved. Leave empty to keep it.' : 'Long code starting with EAA…'}"></label>
        <label>Test event code (only while testing) <input name="capi_test" value="${esc(c.capi_test || '')}" placeholder="For example TEST12345"></label>
        <details class="more"><summary>How to get the access token (2 minutes)</summary><ol class="small">
          <li>Events Manager → your Pixel → <strong>Settings</strong>.</li>
          <li>Scroll to <strong>Conversions API</strong> → <strong>Generate access token</strong>. Copy it and paste it above.</li>
          <li>To test: Events Manager → <strong>Test events</strong> tab → copy the test code, paste it above, save, then tap <strong>Send a test event</strong>. It shows up there within a minute.</li>
          <li>When it works, clear the test code and save again, so real orders count.</li>
        </ol></details>
        <div class="row wrap"><button class="btn small">Save</button><button type="button" class="btn ghost small" data-a="capi-test">Send a test event</button></div>
        ${fbCfg.log.length ? `<h3>Last sent</h3><ul class="alog">${fbCfg.log.slice(0, 8).map((l) => `<li><span class="ch">${esc(l.order_id || 'test')}</span> ${esc(l.note || '')}<br><small class="${l.status_code && l.status_code < 300 ? 'okc' : 'low'}">${l.status_code ? (l.status_code < 300 ? 'Facebook received it' : 'Failed ' + l.status_code + (l.reply ? ' · ' + esc(l.reply) : '')) : l.channel === 'error' ? esc(l.note) : 'Sending…'} · ${esc(new Date(l.at).toLocaleString())}</small></li>`).join('')}</ul>` : ''}
      </form>`}

      <details class="acard more"><summary><strong>Verify your website domain with Facebook</strong></summary>
        <p class="small">Facebook asks you to verify the domain before you can choose purchase as the main event for some campaigns.</p>
        <ol class="small"><li>Business settings → Brand safety → <strong>Domains</strong> → Add your domain.</li>
        <li>Choose <strong>DNS TXT record</strong>, copy the code.</li>
        <li>In Cloudflare → your domain → DNS → Add record → type TXT, name @, paste the code. Save, then click Verify in Facebook.</li></ol>
        <p class="small muted">The free pages.dev address cannot be verified. Use your own domain for ads when you have one.</p>
      </details>`;
  }

  /* ---------- incomplete orders ---------- */
  let draftCache = null; let draftLoading = false; let draftTab = 'open';
  function loadDrafts() {
    if (!BE() || draftLoading) return;
    draftLoading = true;
    BE().drafts().then((r) => { draftCache = r; }).catch((e) => { draftCache = { error: e.message }; })
      .then(() => { draftLoading = false; if (/#\/admin\/drafts/.test(location.hash)) RL().render(); });
  }
  const allDrafts = () => (BE() ? (Array.isArray(draftCache) ? draftCache : []) : (S().drafts || []));
  function draftsView() {
    if (BE() && !draftCache && !draftLoading) loadDrafts();
    if (BE() && !draftCache) return '<h1>Incomplete orders</h1><p class="loading">Loading…</p>';
    if (draftCache && draftCache.error) {
      const m = draftCache.error; draftCache = null;
      return `<h1>Incomplete orders</h1>${m === 'NEEDS_V6' ? needsV6Note() || '<p class="notice bad">The database needs the v6 update.</p>' : `<p class="notice bad">${esc(m)}</p>`}`;
    }
    const all = allDrafts();
    const ordered = new Set(S().orders.map((o) => p10(o.customer && o.customer.phone) + '|' + String(o.createdAt)));
    const counts = { open: 0, contacted: 0, converted: 0, dismissed: 0 };
    all.forEach((d) => { counts[d.status] = (counts[d.status] || 0) + 1; });
    const list = all.filter((d) => d.status === draftTab);
    const shop = ST().businessName || 'Relaxo Bean Bag';
    const msg = (d) => { const it = ((d.data && d.data.items) || []).map((x) => x.name).join(', '); return `আসসালামু আলাইকুম ${d.name || ''}, ${shop} থেকে বলছি। আপনি ${it || 'আমাদের পণ্য'} অর্ডার করতে চেয়েছিলেন, কিন্তু অর্ডারটি সম্পন্ন হয়নি। কোনো প্রশ্ন থাকলে জানাবেন, আমরা অর্ডারটি কনফার্ম করে দিতে পারি।`; };
    const wa = (ph) => { const d = p10(ph); return d.length === 10 ? '880' + d : ''; };
    void ordered;
    return `<h1>Incomplete orders</h1>
      <p class="help">People who typed their mobile number in the order form but did not place the order. A quick call or WhatsApp often turns them into an order. When they order later, they move to "Ordered" by themselves.</p>
      ${!FT().drafts ? '<p class="notice bad">Saving incomplete orders is switched off in <a href="#/admin/features">Features on/off</a>.</p>' : ''}
      <div class="tabs-row">${[['open', 'To call'], ['contacted', 'Called'], ['converted', 'Ordered'], ['dismissed', 'Not interested']].map(([k, l]) => `<button class="btn ${k === draftTab ? '' : 'ghost'} small" data-a="draft-tab" data-k="${k}">${l} (${counts[k] || 0})</button>`).join('')}
        ${BE() ? '<button class="link small" data-a="draft-refresh">Refresh</button>' : ''}</div>
      <ul class="olist">${list.map((d) => { const D = d.data || {}; const L = D.landing && landings().find((x) => x.slug === D.landing); return `<li class="acard">
        <div class="ohead"><strong>${esc(d.name || 'No name')}</strong><span class="ototal">${D.total ? money(D.total) : ''}</span></div>
        <p class="small"><a href="tel:${esc(d.phone)}">${esc(d.phone)}</a> · ${esc(ago(d.updated_at || d.created_at))}${L ? ' · from landing page ' + esc(L.headline || L.slug) : D.source && D.source.source ? ' · came from ' + esc(SRC_NAME(D.source)) : ''}</p>
        <p class="small muted">${(D.items || []).map((x) => `${esc(x.name)}${x.label && x.label !== 'Standard' ? ' (' + esc(x.label) + ')' : ''} × ${x.qty}`).join(', ')}</p>
        ${D.address ? `<p class="small muted">${esc(D.address)}${D.zone ? ' · ' + esc(D.zone) : ''}</p>` : ''}
        ${d.order_id ? `<p class="small">Ordered: <strong>${esc(d.order_id)}</strong></p>` : ''}
        <div class="row wrap">
          <a class="btn small" href="tel:${esc(d.phone)}">Call</a>
          ${wa(d.phone) ? `<a class="btn small wa-btn" href="https://wa.me/${wa(d.phone)}?text=${encodeURIComponent(msg(d))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
          ${d.status !== 'contacted' && d.status !== 'converted' ? `<button class="btn ghost small" data-a="draft-set" data-id="${esc(d.session_id)}" data-s="contacted">Mark called</button>` : ''}
          ${d.status !== 'dismissed' && d.status !== 'converted' ? `<button class="btn ghost small" data-a="draft-set" data-id="${esc(d.session_id)}" data-s="dismissed">Not interested</button>` : ''}
          ${d.status !== 'open' && d.status !== 'converted' ? `<button class="btn ghost small" data-a="draft-set" data-id="${esc(d.session_id)}" data-s="open">Back to "To call"</button>` : ''}
        </div></li>`; }).join('') || '<li class="muted acard">Nothing here.</li>'}</ul>`;
  }

  /* ---------- features on/off ---------- */
  const FEATURES = [
    ['landing', 'Ad landing pages', 'One-page offers with the order form, for Facebook ads.', 'landings'],
    ['drafts', 'Save incomplete orders', 'When someone types a mobile number but does not order, it appears in Incomplete orders.', 'drafts'],
    ['fraud', 'Fake-order check', 'Each order shows a badge from the customer\'s past orders: new, trusted, check or risky.'],
    ['blockRiskyCod', 'No cash on delivery for risky numbers', 'Numbers with too many cancelled orders, or 3 or more orders in a day, must pay first with bKash or Nagad. Checked by the server.'],
    ['whatsappBtn', 'WhatsApp button', 'A round WhatsApp button in the corner of every page.'],
    ['chat', 'Live chat', 'The chat button and the chat window on the store.', 'support'],
    ['wishlist', 'Wishlist (save for later)', 'Heart buttons on products and the Saved page.'],
    ['compare', 'Compare products', 'The Compare tick box on product pages.'],
  ];
  function featuresView() {
    const f = FT(); const st = ST();
    const linked = [
      ['Facebook Pixel', !!(st.pixel && st.pixel.on && st.pixel.id), 'fbads'],
      ['Steadfast courier', !!(st.steadfast && st.steadfast.on && st.steadfast.connected), 'settings'],
      ['Gift cards', !!(st.gift && st.gift.on), 'settings'], ['Loyalty points', !!(st.loyalty && st.loyalty.on), 'settings'],
      ['Wholesale prices', !!(st.wholesale && st.wholesale.on), 'settings'], ['Returns and exchanges', !!(st.returns && st.returns.on), 'settings'],
      ['Store pickup', !!st.pickup, 'settings'], ['Free delivery nationwide', !!st.freeAll, 'settings'],
    ];
    return `<h1>Features on/off</h1>
      <p class="help">Turn store features on or off. Changes show on the store straight away.</p>
      ${needsV6Note()}
      <form class="acard stack" data-aform="features-save">
        ${FEATURES.map(([k, l, d, tab]) => `<label class="check big-switch"><input type="checkbox" name="${k}" ${f[k] ? 'checked' : ''}> <span><strong>${l}</strong>${tab && A.can(tab) ? ` · <a href="#/admin/${tab}">open</a>` : ''}<br><span class="help">${d}</span></span></label>`).join('')}
        <label>Cancelled orders before a number counts as risky <input name="riskCancels" type="number" min="1" max="10" value="${Number(f.riskCancels) || 2}" style="max-width:120px"></label>
        <button class="btn small">Save</button>
      </form>
      <section class="acard"><h2>Other features</h2><p class="help">These have their own settings page.</p>
        <ul class="feat-list">${linked.map(([l, on, tab]) => `<li><span class="pill ${on ? 'on' : 'off'}">${on ? 'On' : 'Off'}</span> ${l}${A.can(tab) ? ` · <a href="#/admin/${tab}">change</a>` : ''}</li>`).join('')}</ul></section>`;
  }

  /* ---------- actions ---------- */
  const act = {
    'lp-toggle'(el) { const L = landings().find((x) => x.id === el.dataset.id); if (!L) return; L.active = L.active === false; RL().save(); A.setFlash(`<p class="notice">"${esc(L.headline || L.slug)}" is now ${L.active ? 'live' : 'off'}.</p>`); RL().render(); },
    'lp-dup'(el) {
      const L = landings().find((x) => x.id === el.dataset.id); if (!L) return;
      const c = JSON.parse(JSON.stringify(L));
      c.id = 'L' + Date.now().toString(36); c.headline = (L.headline || '') + ' (copy)';
      let slug = L.slug + '-2'; let i = 3; while (landings().some((x) => x.slug === slug)) slug = L.slug + '-' + i++;
      c.slug = slug; c.active = false; c.createdAt = new Date().toISOString();
      landings().push(c); RL().save(); A.go('#/admin/landings/' + c.id);
    },
    async 'lp-del'(el) {
      const L = landings().find((x) => x.id === el.dataset.id); if (!L) return;
      if (!await A.ask(`Delete the landing page "${L.headline || L.slug}"? Ads that use its link will show "offer not running".`, 'Delete')) return;
      S().landings = landings().filter((x) => x !== L); RL().save(); A.setFlash('<p class="notice">Landing page deleted.</p>'); RL().render();
    },
    'lp-img-del'(el) { if (!lpEdit) return; keepForm(); lpEdit[el.dataset.k].splice(+el.dataset.i, 1); RL().render(); restoreForm(); },
    'lp-img-first'(el) { if (!lpEdit) return; keepForm(); const a = lpEdit[el.dataset.k]; const [x] = a.splice(+el.dataset.i, 1); a.unshift(x); RL().render(); restoreForm(); },
    'lp-sec-move'(el) {
      const li = el.closest('li'); if (!li) return;
      if (el.dataset.d === '-1' && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling);
      if (el.dataset.d === '1' && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li);
    },
    async 'capi-test'() { try { const r = await BE().capiTest(); RL().toast(r + '. Check Events Manager → Test events.'); fbCfg = null; setTimeout(() => RL().render(), 2500); } catch (e) { RL().toast(e.message); } },
    'draft-tab'(el) { draftTab = el.dataset.k; RL().render(); },
    'draft-refresh'() { draftCache = null; RL().render(); },
    async 'draft-set'(el) {
      const id = el.dataset.id; const s = el.dataset.s;
      const d = allDrafts().find((x) => x.session_id === id); if (!d) return;
      if (BE()) { try { await BE().draftUpdate(id, { status: s }); } catch (e) { return RL().toast(e.message); } }
      d.status = s; if (!BE()) RL().save();
      RL().render();
    },
    async 'send-steadfast'(el) {
      const o = S().orders.find((x) => x.id === el.dataset.id);
      if (!o) return;
      if (!BE()) {
        if (o.courier && o.courier.consignmentId) return;
        const n = Math.floor(100000 + Math.random() * 900000);
        o.courier = { name: 'Steadfast', state: 'booked', consignmentId: 'SF' + n, tracking: 'RB' + n.toString(36).toUpperCase(), sentAt: new Date().toISOString(), cod: /Due on delivery/.test(o.paymentStatus) ? o.total : 0, status: 'in_review' };
        if (['Placed', 'Confirmed'].includes(o.status)) A.setOrderStatus(o.id, 'Packed');
        RL().save(); A.setFlash(`<p class="notice">${esc(o.id)} sent to Steadfast (demo). Cash to collect ${money(o.courier.cod)}.</p>`); RL().render();
        return;
      }
      el.disabled = true; el.textContent = 'Booking…';
      try {
        await BE().flushNow();
        await BE().steadfastSend(o.id);
        await BE().pullAdmin(S());
        A.setFlash(`<p class="notice">${esc(o.id)} sent to Steadfast. The consignment number appears in a few seconds.</p>`);
        RL().render();
        setTimeout(() => sfSync(true), 3000); setTimeout(() => sfSync(true), 9000);
      } catch (e) { RL().toast(e.message); el.disabled = false; el.textContent = 'Send to Steadfast'; }
    },
    'sf-sync'() { sfSync(false); },
    async 'sf-check'(el) {
      if (!BE()) return RL().toast('Works on the live site.');
      el.disabled = true; el.textContent = 'Asking Steadfast…';
      try { const n = await BE().steadfastCheck(); RL().toast(n ? `Checking ${n} parcel(s)…` : 'No parcels to check.'); if (n) setTimeout(() => sfSync(false), 4000); else { el.disabled = false; el.textContent = 'Update delivery status from Steadfast'; } }
      catch (e) { RL().toast(e.message); el.disabled = false; el.textContent = 'Update delivery status from Steadfast'; }
    },
    restock(el) {
      const o = S().orders.find((x) => x.id === el.dataset.id); if (!o || o.restocked) return;
      o.items.forEach((it) => { for (const p of S().products) { const v = p.variants.find((x) => x.id === it.variantId); if (v) { v.stock += it.qty; break; } } });
      o.restocked = true; RL().save(); A.setFlash(`<p class="notice">Items from ${esc(o.id)} added back to stock.</p>`); RL().render();
    },
  };
  /* keep what was typed in the landing editor when photos are added or removed */
  let kept = null;
  function keepForm() { const f = document.querySelector('form[data-aform="lp-save"]'); if (f && lpEdit) { kept = [...f.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value]); kept.order = [...f.querySelectorAll('.lp-secs li')].map((li) => li.dataset.k); } }
  function restoreForm() {
    const f = document.querySelector('form[data-aform="lp-save"]'); if (!f || !kept) return;
    kept.forEach(([n, v]) => { const e = f.elements[n]; if (!e || e.type === 'file') return; if (e.type === 'checkbox') e.checked = v; else if (e.length && !e.tagName) return; else e.value = v; });
    const ul = f.querySelector('.lp-secs'); if (ul && kept.order) kept.order.forEach((k) => { const li = ul.querySelector(`li[data-k="${k}"]`); if (li) ul.appendChild(li); });
    kept = null;
  }

  const change = {
    async 'lp-img-add'(el) {
      if (!lpEdit) return;
      const k = el.dataset.k; const files = [...el.files].slice(0, 10);
      keepForm();
      for (const file of files) { try { lpEdit[k] = lpEdit[k] || []; lpEdit[k].push(await A.resizeImage(file, 1200)); } catch (e) { RL().toast('Could not read a photo.'); } }
      RL().render(); restoreForm();
    },
  };

  const forms = {
    'lp-create'(f) {
      const p = RL().productById(String(new FormData(f).get('productId') || ''));
      if (!p) return RL().toast('Choose a product.');
      const L = newLanding(p);
      landings().push(L); RL().save(); lpEdit = null;
      A.setFlash('<p class="notice">Page created from the product. Check the text, then save.</p>');
      A.go('#/admin/landings/' + L.id);
    },
    async 'lp-save'(f) {
      if (!lpEdit) return;
      const L = readLanding(f, JSON.parse(JSON.stringify(lpEdit)));
      if (!RL().productById(L.productId)) return RL().toast('Choose a product.');
      if (landings().some((x) => x.slug === L.slug && x.id !== L.id)) return RL().toast('Another landing page already uses that link. Change the page link.');
      const p = RL().productById(L.productId);
      if (L.offerPrice && L.offerPrice >= p.price) return RL().toast(`The offer price must be lower than the normal price (${money(p.price)}). Or leave it empty.`);
      if (L.countdown.mode === 'date' && !L.countdown.end) return RL().toast('Choose when the timer ends, or pick another timer.');
      const btn = f.querySelector('.savebar .btn'); if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
      try {
        L.images = await uploadAll(lpEdit.images || []);
        L.reviewImages = await uploadAll(lpEdit.reviewImages || []);
      } catch (e) { if (btn) { btn.disabled = false; btn.textContent = 'Save landing page'; } return RL().toast(e.message); }
      const i = landings().findIndex((x) => x.id === L.id);
      if (i >= 0) landings()[i] = L; else landings().push(L);
      lpEdit = null;
      RL().save();
      A.setFlash(`<p class="notice">Landing page saved. <a href="#/l/${esc(L.slug)}" target="_blank" rel="noopener">Open it</a> · <button class="link" data-a="copy" data-text="${esc(utmLink(L))}">Copy ad link</button></p>`);
      A.go('#/admin/landings');
    },
    'pixel-save'(f) {
      const fd = new FormData(f);
      const id = String(fd.get('id') || '').replace(/\D/g, '');
      if (fd.has('on') && !/^\d{6,20}$/.test(id)) return RL().toast('Paste the Pixel ID: only numbers, usually 15 or 16 digits.');
      ST().pixel = { on: fd.has('on'), id };
      RL().save(); A.savedFlash('Pixel'); RL().render();
    },
    async 'capi-save'(f) {
      const fd = new FormData(f);
      const patch = { capi_on: fd.has('capi_on'), capi_test: String(fd.get('capi_test') || '').trim() };
      const tk = String(fd.get('capi_token') || '').trim(); if (tk) patch.capi_token = tk;
      if (patch.capi_on && !(tk || (fbCfg && fbCfg.cfg.capi_token))) return RL().toast('Paste the access token first.');
      if (patch.capi_on && !(ST().pixel && ST().pixel.id)) return RL().toast('Save the Pixel ID first.');
      try { await BE().saveAlertSettings(patch); fbCfg = null; A.savedFlash('Conversions API'); RL().render(); } catch (e) { RL().toast(e.message); }
    },
    'features-save'(f) {
      const fd = new FormData(f);
      const out = Object.assign({}, FT());
      FEATURES.forEach(([k]) => { out[k] = fd.has(k); });
      out.riskCancels = Math.max(1, Math.min(10, parseInt(fd.get('riskCancels'), 10) || 2));
      ST().features = out;
      RL().save(); A.savedFlash('Features'); RL().render();
    },
    async 'set-steadfast'(f) {
      const fd = new FormData(f); const sf = ST().steadfast || (ST().steadfast = {});
      const key = String(fd.get('apiKey') || '').trim(), sec = String(fd.get('secretKey') || '').trim();
      if ((key || sec) && (!key || !sec)) { A.setFlash('<p class="notice bad">Enter both the API key and the secret key.</p>'); return RL().render(); }
      sf.on = fd.has('on');
      if (!BE()) {
        if (key) Object.assign(sf, { connected: true, keyHint: key.slice(-4), testedAt: new Date().toLocaleString() });
        RL().save(); A.setFlash(`<p class="notice">${sf.connected ? 'Steadfast settings saved (demo).' : 'Saved. Add your keys to connect.'}</p>`); return RL().render();
      }
      const btn = f.querySelector('button.btn'); if (btn) { btn.disabled = true; btn.textContent = 'Testing…'; }
      try {
        if (key) await BE().saveAlertSettings({ sf_key: key, sf_secret: sec });
        if (key || !sf.connected) {
          const rid = await BE().steadfastTest();
          let ans = null;
          for (let i = 0; i < 8 && !ans; i++) { await new Promise((r) => setTimeout(r, 1500)); ans = await BE().steadfastAnswer(rid); }
          let bal = null; try { bal = JSON.parse(ans.body).current_balance; } catch (e) { /* ignore */ }
          if (!ans || ans.status !== 200) throw new Error(ans ? `Steadfast did not accept the keys (${ans.status || 'no answer'}). Check them in the Steadfast panel → API.` : 'Steadfast did not answer. Try again in a minute.');
          Object.assign(sf, { connected: true, keyHint: key ? key.slice(-4) : sf.keyHint, testedAt: new Date().toLocaleString(), balance: bal });
        }
        RL().save(); A.setFlash(`<p class="notice">Steadfast is connected${sf.balance != null ? `. Balance ${money(sf.balance)}` : ''}. Use "Send to Steadfast" on each order.</p>`);
      } catch (e) { RL().save(); A.setFlash(`<p class="notice bad">${esc(e.message)}</p>`); }
      RL().render();
    },
  };

  function settingsSteadfastNote() {
    return BE() ? '<p class="help">Keys go to the secure database and can never be read back from this page. Only the Owner and Managers can change them.</p>' : '<p class="help"><strong>In this demo the keys are not stored</strong>: it only pretends to connect.</p>';
  }

  function after() {
    const h = location.hash || '';
    if (/#\/admin\/orders/.test(h) && BE() && S().orders.some((o) => o.courier && ['sending', 'checking'].includes(o.courier.state))) setTimeout(() => sfSync(true), 1500);
    if (!/#\/admin\/landings\/./.test(h)) lpEdit = null;
  }

  window.RELAXO_ADMIN_EXT = {
    init(api) { A = api; },
    groups: [['Facebook ads', [['landings', 'Landing pages'], ['fbads', 'Pixel and ad results'], ['drafts', 'Incomplete orders']]]],
    setupTabs: [['features', 'Features on/off']],
    desc: { landings: 'One-page offers for ads', fbads: 'Pixel, Conversions API, results', drafts: 'Call people who did not finish', features: 'Turn features on or off' },
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l5 4V6L7 10H4Z M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    views: { landings: (args) => (args[0] ? landingEditor(args[0]) : landingsList()), fbads: fbView, drafts: draftsView, features: featuresView },
    act, change, forms, orderExtras, courierLine, ordersTop, after, settingsSteadfastNote, riskOf,
    pendingDrafts: () => allDrafts().filter((d) => d.status === 'open').length,
  };
})();
