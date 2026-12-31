/* Relaxo demo admin. Staff roles, orders, stock, imports, coupons, reviews, returns, chat, purchasing,
   POS, gift cards, analytics, email and webhooks (simulated), reports, backup, AI tools (demo templates), SEO. */
(function () {
  'use strict';

  const RL = window.RELAXO;
  const RD = window.RELAXO_DATA;
  const money = RL.money;
  const esc = RL.esc;
  const today = RL.today;
  const ROLE_KEY = 'relaxo-admin-role';
  let flashAdmin = '';
  let lastCsvMsg = '';
  let lastReceipt = '';
  let lastAi = '';
  let lastSitemap = '';
  let adminChat = null;

  const GROUPS = [
    ['Orders and payments', [['dashboard', 'Home'], ['orders', 'Orders'], ['analytics', 'Visitor report'], ['payments', 'Payment verification'], ['returns', 'Returns'], ['pos', 'Shop counter (POS)']]],
    ['Products', [['products', 'Products'], ['best', 'Best Selling Products'], ['arrivals', 'New arrivals'], ['popular', 'Popular products'], ['bulk', 'Bulk upload'], ['categories', 'Categories'], ['coupons', 'Coupons'], ['giftcards', 'Gift cards']]],
    ['Customers', [['customers', 'Customers'], ['support', 'Live chat'], ['inbox', 'Messages and requests'], ['reviews', 'Reviews and business']]],
    ['Website and setup', [['editor', 'Easy editor'], ['settings', 'Store settings'], ['alerts', 'Alerts and auto payments']]],
    ['Advanced', [['import', 'Import and export'], ['po', 'Purchase orders'], ['email', 'Email and webhooks'], ['reports', 'Reports'], ['backup', 'Backup'], ['ai', 'AI tools (demo)'], ['staff', 'Staff and integrations'], ['seo', 'SEO and sitemap']]],
  ];
  const EXT = window.RELAXO_ADMIN_EXT || null;
  if (EXT) {
    const adv = GROUPS.findIndex((g) => g[0] === 'Advanced');
    GROUPS.splice(adv < 0 ? GROUPS.length : adv, 0, ...EXT.groups);
    const setup = GROUPS.find((g) => g[0] === 'Website and setup'); if (setup) setup[1].push(...EXT.setupTabs);
  }
  const DESC = {
    orders: 'Confirm, pack and ship', payments: 'Check bKash, Nagad, Rocket', returns: 'Return and exchange requests', pos: 'Sell in the shop',
    analytics: 'Visitors, ads, buyers, who left', best: 'Choose what the homepage shows',
    products: 'Add, edit or hide a product', bulk: 'Many products at once', categories: 'Add, rename, reorder', coupons: 'Discount codes', giftcards: 'Gift card codes',
    customers: 'Accounts and passwords', support: 'Reply to customers', inbox: 'Contact, business, gift requests', reviews: 'Approve reviews',
    editor: 'Posters, sections, contact details', settings: 'Delivery, payments, returns', alerts: 'Telegram, WhatsApp, email, auto payments',
  };
  const GICON = {
    'Orders and payments': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    Products: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z M3 7.5 12 12l9-4.5M12 12v9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    Customers: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    'Website and setup': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  };
  if (EXT) { Object.assign(DESC, EXT.desc); EXT.groups.forEach((g) => { GICON[g[0]] = EXT.icon; }); }
  const TABS = GROUPS.flatMap((g) => g[1]);
  const ALL = TABS.map((t) => t[0]);
  const PERMS = {
    Owner: ALL,
    Manager: ALL.filter((t) => t !== 'staff' && t !== 'backup'),
    Inventory: ['dashboard', 'orders', 'products', 'best', 'arrivals', 'popular', 'bulk', 'categories', 'import', 'po', 'pos'],
    Support: ['dashboard', 'orders', 'payments', 'returns', 'reviews', 'support', 'inbox', 'customers', 'drafts'],
  };
  const COLOR_PRESETS = [['Navy', '#1D2B4F'], ['Sand', '#D9C8A9'], ['Forest', '#3E6B5C'], ['Charcoal', '#3A3D45'], ['Mustard', '#E0A030'], ['Black', '#1A1A1A'], ['Brown', '#7A4E3A'], ['Grey', '#9AA0A6'], ['Red', '#B5462F'], ['Blue', '#2F5DA8'], ['Cream', '#EFE6D2'], ['Orange', '#E57A2E'], ['Purple', '#6B4C9A'], ['Green', '#4F8A3C']]
    .map(([n, h]) => [n, (RD.COLOR_HEX && RD.COLOR_HEX[n]) || h]);
  const slugify = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  let menuOpen = false;
  let draft = { key: null, images: [] };
  let lastUnread = 0;

  /* Make phone photos small enough to store: longest side 900px, JPEG. */
  function resizeImage(file, max) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onerror = reject;
      r.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const k = Math.min(1, (max || 900) / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.92));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }
  const linkOptions = (cur) => {
    const opts = [['#/shop', 'All products'], ...S().categories.map((c) => [`#/shop?cat=${c.slug}`, 'Category: ' + c.name]),
      ['#/shop?tag=classic', 'Classic bean bags'], ['#/shop?tag=gaming', 'Gaming bean bags'], ['#/shop?tag=reading', 'Reading bean bags'], ['#/shop?tag=kids', 'Kids bean bags'], ['#/shop?tag=lounge', 'Lounge bean bags'], ['#/shop?tag=office', 'Office bean bags'],
      ['#/bundles', 'Bundles'], ['#/gift-cards', 'Gift cards'], ['#/business', 'Business accounts'], ['#/contact', 'Contact page']];
    if (cur && !opts.some((o) => o[0] === cur)) opts.push([cur, cur]);
    return opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
  };
  const pic = (p) => (p.images && p.images.length ? `<img src="${esc(RL.smallUrl(p.images[0]))}" alt="" loading="lazy">` : RL.art(p.category === 'covers' ? 'cover' : p.category === 'refills' ? 'refill' : p.category === 'bundles' ? 'bundle' : p.category === 'accessories' ? 'accessory' : (p.tags[0] || 'classic'), (p.variants[0] || {}).hex || '#1D2B4F', { label: p.name }));
  const unreadFor = (sid) => {
    const seen = (S().chatMeta[sid] || {}).seen || '';
    return S().chat.filter((m) => m.sessionId === sid && m.from === 'customer' && m.at > seen).length;
  };
  const ST = () => S().settings;
  const pendingPays = () => S().orders.filter((o) => o.manualPay && o.manualPay.status === 'pending');
  const totalUnread = () => [...new Set(S().chat.map((m) => m.sessionId))].reduce((a, sid) => a + unreadFor(sid), 0);

  const RETURN_NEXT = { Requested: 'Approved', Approved: 'Received', Received: 'Refunded' };
  const STATUSES = ['Placed', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];
  const INTEGRATIONS = [
    ['Payments: bKash, Nagad, card gateway', 'Live checkout payments', 'Merchant accounts and API keys from the owner'],
    ['Courier: Pathao, Steadfast, RedX or own riders', 'Dispatch and delivery status', 'Courier account and API access'],
    ['Email provider', 'Order and status emails', 'Provider account and a sending domain'],
    ['SMS provider', 'Order and delivery messages', 'Provider account and sender ID'],
    ['Social sign-in: Google, Facebook', 'Sign-in with social accounts', 'OAuth app registered by the owner'],
    ['AI provider', 'Real product and support drafts', 'Server-side key only; never in the browser'],
    ['Analytics', 'Conversion reporting', 'Owner analytics property'],
    ['POS hardware', 'In-person sales', 'Vendor device and SDK'],
  ];

  const can = (tab) => tab === 'password' ? !!role() : (PERMS[role()] || []).includes(tab);
  const BEa = () => (RL.BE && RL.BE.active ? RL.BE : null);
  /* Confirm box drawn by the page (browser pop-ups are blocked inside WhatsApp and Facebook). */
  function ask(message, okLabel) {
    return new Promise((resolve) => {
      const old = document.getElementById('ask'); if (old) old.remove();
      const box = document.createElement('div');
      box.id = 'ask'; box.className = 'ask-layer';
      box.innerHTML = `<div class="ask" role="alertdialog" aria-modal="true" aria-labelledby="ask-msg"><p id="ask-msg"></p><div class="ask-btns"><button type="button" class="btn ghost small" data-k="no">Cancel</button><button type="button" class="btn small danger-fill" data-k="yes"></button></div></div>`;
      box.querySelector('#ask-msg').textContent = message;
      box.querySelector('[data-k=yes]').textContent = okLabel || 'Yes, continue';
      const done = (v) => { box.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') done(false); };
      box.addEventListener('click', (e) => { const k = e.target.dataset && e.target.dataset.k; if (k) done(k === 'yes'); else if (e.target === box) done(false); });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(box);
      box.querySelector('[data-k=yes]').focus();
    });
  }
  const go = (h) => { if (location.hash === h) RL.render(); else location.hash = h; };
  const role = () => (RL.BE && RL.BE.active ? (RL.BE.role || '') : RL.BE && RL.BE.offline ? '' : (sessionStorage.getItem(ROLE_KEY) || ''));
  const S = () => RL.state;
  const kpi = (label, val) => `<div class="kpi"><span>${esc(label)}</span><strong>${val}</strong></div>`;
  const findVariant = (vid) => {
    for (const p of S().products) { const v = p.variants.find((x) => x.id === vid); if (v) return v; }
    return null;
  };
  const allVariants = () => S().products.flatMap((p) => p.variants.map((v) => ({ id: v.id, label: p.name + (v.label === 'Standard' ? '' : ' · ' + v.label) })));
  const catSlugs = () => S().categories.map((c) => c.slug);
  const nextProductId = () => 'P' + String(Math.max(0, ...S().products.map((p) => parseInt(p.id.slice(1), 10))) + 1).padStart(4, '0');

  function downloadFile(name, type, text) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadCsv(name, rows) {
    const csv = rows.map((r) => r.map((c) => { const s = String(c == null ? '' : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');
    downloadFile(name, 'text/csv', csv);
  }

  /* ---------- login ---------- */
  let loginMode = 'in'; let loginEmail = '';
  /* The sign-in page: the logo as a room. A round window, a bean bag and a plant; the sky follows the time of day. */
  const skyNow = () => { const h = new Date().getHours(); return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'evening' : 'night'; };
  const hello = () => { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening'; };
  const SCENE = `<svg viewBox="0 0 800 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sky-a"/><stop offset="1" class="sky-b"/></linearGradient>
      <linearGradient id="g-bag" x1=".15" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#FBF3E4"/><stop offset=".55" stop-color="#EADBC0"/><stop offset="1" stop-color="#C9B08A"/></linearGradient>
      <linearGradient id="g-pouf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5C9080"/><stop offset="1" stop-color="#2F5447"/></linearGradient>
      <clipPath id="g-win"><circle cx="400" cy="440" r="272"/></clipPath>
    </defs>
    <rect class="wall" width="800" height="900"/>
    <g clip-path="url(#g-win)">
      <rect x="128" y="168" width="544" height="544" fill="url(#g-sky)"/>
      <g class="stars"><circle cx="230" cy="330" r="3"/><circle cx="300" cy="250" r="2.4"/><circle cx="520" cy="236" r="3"/><circle cx="610" cy="380" r="2.4"/><circle cx="350" cy="350" r="2"/><circle cx="455" cy="290" r="2"/><circle cx="196" cy="450" r="2.4"/></g>
      <g class="sun"><circle cx="478" cy="440" r="104"/><g class="moon"><circle cx="446" cy="410" r="15"/><circle cx="510" cy="452" r="22"/><circle cx="470" cy="486" r="10"/></g></g>
      <path class="hill" d="M100 640 C210 560 330 590 430 620 C540 652 620 590 720 610 L720 730 L100 730Z"/>
    </g>
    <circle class="frame" cx="400" cy="440" r="272"/>
    <rect class="floor" y="742" width="800" height="158"/>
    <ellipse class="rug" cx="400" cy="800" rx="340" ry="46"/>
    <g class="plant">
      <path class="stem" d="M664 760 C660 660 668 590 650 500 M662 660 C684 610 702 580 726 548 M662 700 C640 660 622 640 598 622"/>
      <path class="leaf" d="M650 506 C604 474 594 420 612 372 C654 400 676 450 650 506Z"/>
      <path class="leaf l2" d="M724 552 C716 500 744 456 788 436 C796 488 776 534 724 552Z"/>
      <path class="leaf l2" d="M600 624 C556 628 526 602 514 566 C556 560 592 582 600 624Z"/>
      <path d="M618 752 H712 L700 822 Q699 830 690 830 H640 Q631 830 630 822Z" fill="#F2A93B"/><path d="M612 744 H718 V764 H612Z" fill="#D98E1C"/>
    </g>
    <g class="bag" data-a="bag-sit">
      <ellipse cx="352" cy="806" rx="222" ry="20" fill="#0B1226" opacity=".38"/>
      <path d="M160 792 C118 738 136 640 180 580 C210 538 226 482 268 462 C316 440 362 462 382 512 C400 556 452 566 506 596 C566 630 590 700 566 756 C556 782 536 796 506 800 C404 814 252 814 196 804 C180 802 168 800 160 792Z" fill="url(#g-bag)"/>
      <path d="M382 512 C400 556 452 566 506 596 C566 630 590 700 566 756 C540 690 470 660 400 660 C322 660 262 636 238 566 C262 604 330 624 372 600 C392 586 392 548 382 512Z" fill="#B99C70" opacity=".34"/>
      <g fill="none" stroke="#9C8058" stroke-width="4" stroke-linecap="round" opacity=".75"><path d="M284 460 C262 520 246 560 252 604 C262 650 322 664 392 660 C466 658 532 684 560 742"/><path d="M252 604 C214 660 206 734 222 796"/><path d="M392 660 C398 710 396 760 386 806"/><path d="M330 474 C340 524 338 566 322 606"/></g>
      <path d="M268 462 C276 446 300 438 318 448 C312 458 298 464 284 462Z" fill="#9C8058"/>
    </g>
    <g class="pouf"><path d="M60 806 C44 776 52 736 88 726 C122 716 160 720 178 744 C194 768 190 800 172 812 C140 824 84 824 60 806Z" fill="url(#g-pouf)"/><path d="M118 720 C112 750 112 790 118 820 M66 748 C96 762 146 762 180 750" fill="none" stroke="#24443A" stroke-width="3.5" stroke-linecap="round" opacity=".7"/></g>
  </svg>`;
  const gate = (title, inner) => `<section class="gate" data-sky="${skyNow()}"><div class="gate-scene">${SCENE}</div>
    <div class="gate-panel"><div class="gate-in"><img src="/logo-full.png" alt="Relaxo Bean Bag" class="gate-logo" width="918" height="716"><h1>${title}</h1>${inner}<p class="gate-back"><a href="/">Go to the store</a></p></div></div></section>`;
  function loginView() {
    if (BEa()) {
      const note = flashAdmin; flashAdmin = '';
      const title = { in: hello(), up: 'Create your password', reset: 'Reset your password' }[loginMode];
      const say = loginMode === 'up' ? 'Use the email the owner added to the staff list, and choose a password of at least 8 characters.' : loginMode === 'reset' ? 'We will email you a link to choose a new one.' : 'Sign in to run the shop.';
      return gate(title, `<p class="gate-say">${say}</p>${note || ''}
        <form class="stack gate-form" data-aform="admin-login" data-mode="${loginMode}">
          <label>Email <input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" value="${esc(loginEmail)}" required></label>
          ${loginMode !== 'reset' ? `<label>Password <span class="pw-wrap"><input name="password" type="password" minlength="8" autocomplete="${loginMode === 'up' ? 'new-password' : 'current-password'}" required><button type="button" class="pw-eye" data-action="pw-toggle" aria-label="Show password">Show</button></span></label>` : ''}
          <button class="btn" type="submit">${loginMode === 'in' ? 'Sign in' : loginMode === 'up' ? 'Create account' : 'Send reset link'}</button>
        </form>
        <p class="gate-links">${loginMode !== 'in' ? '<button class="link" data-a="login-mode" data-m="in">Back to sign in</button>' : '<button class="link" data-a="login-mode" data-m="reset">Forgot password?</button><button class="link" data-a="login-mode" data-m="up">First time? Create a password</button>'}</p>`);
    }
    if (RL.BE && RL.BE.offline) return gate('Cannot reach the server', '<p class="gate-say">Check your internet connection, then try again.</p><button class="btn gate-try" data-a="reload">Try again</button>');
    return gate(hello(), `<p class="gate-say">Demo: pick a role. Each role sees only its own tabs, and no password is checked.</p>
      <form class="stack gate-form" data-aform="admin-login">
        <label>Role <select name="role">${Object.keys(PERMS).map((r) => `<option>${r}</option>`).join('')}</select></label>
        <button class="btn" type="submit">Enter admin</button>
      </form>`);
  }
  function bagSit() { const g = document.querySelector('.gate .bag'); if (g) { g.classList.remove('sit'); void g.getBoundingClientRect(); g.classList.add('sit'); } }

  /* ---------- tabs ---------- */
  function dashboard() {
    const orders = S().orders.filter((o) => o.status !== 'Cancelled');
    const revenue = orders.reduce((a, o) => a + o.total, 0);
    const aov = orders.length ? Math.round(revenue / orders.length) : 0;
    const low = S().products.flatMap((p) => p.variants.filter((v) => v.stock <= 5).map((v) => ({ p, v })));
    const chatSessions = new Set(S().chat.filter((m) => m.from === 'customer').map((m) => m.sessionId)).size;
    const pendingRev = S().reviews.filter((r) => r.status === 'pending').length;
    const days = [...new Set(orders.map((o) => o.createdAt))].sort().slice(-14);
    const byDay = days.map((d) => orders.filter((o) => o.createdAt === d).reduce((a, o) => a + o.total, 0));
    const max = Math.max(1, ...byDay);
    const bars = byDay.map((v, i) => {
      const h = Math.round((v / max) * 140);
      const x = i * 34 + 10;
      return `<rect x="${x}" y="${160 - h}" width="22" height="${h}" rx="2"><title>${days[i]}: ${money(v)}</title></rect><text x="${x + 11}" y="178" text-anchor="middle">${days[i].slice(8)}</text>`;
    }).join('');
    const top = {};
    S().orders.forEach((o) => o.items.forEach((it) => { top[it.name] = (top[it.name] || 0) + it.qty; }));
    const topList = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const jobs = [['payments', 'Verify payments', pendingPays().length ? pendingPays().length + ' waiting' : 'bKash, Nagad, Rocket'], ['products/new', 'Add a new product', 'Photos, price and stock'], ['support', 'Reply to customers', totalUnread() ? totalUnread() + ' new message(s)' : 'Live chat inbox'], ['editor', 'Change homepage posters', 'Pictures, titles and offers'], ['orders', 'Update an order', 'Confirm, pack, ship'], ['categories', 'Edit categories', 'Add, rename, reorder'], ['products', 'Change a price or stock', 'Find a product and edit it']].filter(([k]) => can(k.split('/')[0]));
    const today = new Date().toISOString().slice(0, 10);
    const todays = S().orders.filter((o) => o.createdAt === today && o.status !== 'Cancelled');
    const newOnes = S().orders.filter((o) => o.status === 'Placed').length;
    const now = [
      ['orders', 'New orders', newOnes, newOnes ? 'Waiting to be confirmed' : 'All confirmed'],
      ['payments', 'Payments to check', pendingPays().length, 'bKash, Nagad, Rocket'],
      ['support', 'Unread chats', totalUnread(), 'Live chat'],
      ['products', 'Low stock', low.length, '5 or fewer left'],
    ].filter(([k]) => can(k));
    const who = (BEa() && BEa().email) || role();
    void jobs;
    return `<div class="home-head"><h1>Home</h1><p class="muted">Today: ${todays.length} order${todays.length === 1 ? '' : 's'}, ${money(todays.reduce((a, o) => a + o.total, 0))}</p></div>
      <div class="now-tiles">${now.map(([k, t, n, d]) => `<a href="#/admin/${k}" class="${n ? 'hot' : ''}"><span>${t}</span><strong>${n}</strong><small>${d}</small></a>`).join('')}</div>
      ${GROUPS.filter(([g]) => g !== 'Advanced').map(([g, items]) => { const mine = items.filter(([k]) => k !== 'dashboard' && can(k)); return mine.length ? `<section class="ablock"><h2><span class="gi">${GICON[g] || ''}</span>${g}</h2><div class="atiles">${mine.map(([k, l]) => `<a href="#/admin/${k}"><strong>${l}</strong><span>${DESC[k] || ''}</span></a>`).join('')}</div></section>` : ''; }).join('')}
      <details class="ablock sales"><summary><h2>Sales summary</h2></summary>
      <div class="kpis">${kpi('Orders (excl. cancelled)', orders.length)}${kpi('Revenue', money(revenue))}${kpi('Average order', money(aov))}${kpi('Pending reviews', pendingRev)}${kpi('Low-stock options', low.length)}${kpi('Chat customers', chatSessions)}</div>
      <h2>Revenue by day (last ${days.length} days)</h2>
      <svg class="chart" viewBox="0 0 ${days.length * 34 + 20} 190" role="img" aria-label="Revenue by day">${bars}</svg>
      <div class="two">
        <div><h2>Top products (units)</h2>${topList.length ? '<ol>' + topList.map(([n, q]) => `<li>${esc(n)}: ${q}</li>`).join('') + '</ol>' : '<p class="muted">No sales yet.</p>'}</div>
        <div><h2>Low stock (5 or fewer)</h2>${low.length ? '<ul>' + low.slice(0, 8).map(({ p, v }) => `<li>${esc(p.name)}${v.label === 'Standard' ? '' : ' (' + esc(v.label) + ')'}: ${v.stock}</li>`).join('') + '</ul>' : '<p class="muted">Nothing at 5 or fewer.</p>'}</div>
      </div></details>`;
  }

  const waNum = (ph) => { const d = String(ph || '').replace(/[^0-9]/g, '').slice(-10); return d.length === 10 ? '880' + d : ''; };
  function waTemplates(o) {
    const name = (o.customer && o.customer.name) || '';
    const items = (o.items || []).map((it) => `${it.name}${it.label && it.label !== 'Standard' ? ` (${it.label})` : ''} x ${it.qty}`).join(', ');
    const shop = ST().businessName || 'Relaxo Bean Bag';
    const site = location.origin;
    return [
      ['Order confirmed', `Hi ${name}, thank you for ordering from ${shop}! Your order ${o.id} (${items}) for ${money(o.total)} is confirmed. We will let you know when it is on the way.`],
      ['Payment received', `Hi ${name}, we have received your payment for order ${o.id}. Thank you! We are preparing your order now.`],
      ['On the way', `Hi ${name}, your order ${o.id} is on the way${o.courier && o.courier.tracking ? ` with ${o.courier.name || 'our courier'} (tracking code ${o.courier.tracking})` : ''}. Please keep your phone on so the rider can reach you.`],
      ['Delivered, thank you', `Hi ${name}, we hope you enjoy your new bean bag! If anything is not right, just reply here. You can see your orders at ${site}/#/account`],
      ['Write my own', `Hi ${name}, about your order ${o.id}: `],
    ];
  }

  /* One order with everything needed to pack and deliver it. */
  function orderCard(o) {
    const c = o.customer || {}; const wa = waNum(c.phone);
    const place = c.address || (o.pickupPoint ? 'Store pickup: ' + ((S().pickupPoints.find((x) => x.id === o.pickupPoint) || {}).name || o.pickupPoint) : o.delivery || '');
    const full = [c.name, c.phone, place].filter(Boolean).join('\n');
    const sum = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
    const pieces = (o.items || []).reduce((n, it) => n + Number(it.qty || 0), 0);
    return `<li class="acard ocard">
        <div class="ohead"><div><strong>${esc(o.id)}</strong><span class="ost ost-${esc(String(o.status).toLowerCase())}">${esc(o.status)}</span><small>${esc(o.createdAt)} · ${esc(o.channel || 'Web')}</small></div><span class="ototal">${money(o.total)}</span></div>
        ${EXT ? EXT.orderExtras(Object.assign({}, o, { note: '' })) : ''}
        <section class="oaddr"><h3>Deliver to</h3>
          <p><b>${esc(c.name || 'Customer')}</b>${c.phone ? ` <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : ''}</p>
          <p>${esc(place) || '<span class="low">No address given</span>'}</p>
          ${c.zone ? `<p class="small muted">${esc(c.zone)}</p>` : ''}${c.email ? `<p class="small"><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></p>` : ''}
          <button type="button" class="link small" data-a="copy" data-text="${esc(full)}">Copy name, phone and address</button>
        </section>
        ${o.note ? `<p class="onote"><b>Customer note:</b> ${esc(o.note)}</p>` : ''}
        <section class="oitems"><h3>${pieces} item${pieces === 1 ? '' : 's'} ordered</h3>
          <ul>${(o.items || []).map((it) => { const x = RL.itemInfo(it); return `<li>
            ${x.p ? `<a class="oi-pic" href="#/product/${esc(x.p.slug)}" target="_blank" rel="noopener" aria-label="See ${esc(it.name)} on the store">${x.pic}</a>` : `<span class="oi-pic">${x.pic}</span>`}
            <div><b>${esc(it.name)}</b><p class="oi-tags">${x.size ? `<span>Size <b>${esc(x.size)}</b></span>` : ''}${x.color ? `<span>${x.hex ? `<i style="background:${esc(x.hex)}"></i>` : ''}Colour <b>${esc(x.color)}</b></span>` : ''}${x.label ? `<span>${esc(x.label)}</span>` : ''}<span>Qty <b>${esc(it.qty)}</b></span></p><small class="muted">${money(it.unit)} each</small></div>
            <strong>${money(it.unit * it.qty)}</strong></li>`; }).join('')}</ul>
        </section>
        <dl class="osum">${sum('Subtotal', money(o.subtotal))}${o.discount ? sum('Discount', '− ' + money(o.discount)) : ''}${sum('Delivery', o.shipping ? money(o.shipping) : 'Free')}${o.codFee ? sum('Cash on delivery fee', money(o.codFee)) : ''}${o.giftUsed ? sum('Gift card', '− ' + money(o.giftUsed)) : ''}${o.loyaltyUsed ? sum('Loyalty points', '− ' + money(o.loyaltyUsed)) : ''}${sum('<b>Total</b>', `<b>${money(o.total)}</b>`)}${sum('Payment', `${esc(o.payment)}<br><small>${esc(o.paymentStatus)}</small>`)}</dl>
        ${o.manualPay ? `<p class="small ${o.manualPay.status === 'pending' ? 'low' : ''}">${esc(o.manualPay.method)} TrxID ${esc(o.manualPay.trxId)}${o.manualPay.sender ? ` from ${esc(o.manualPay.sender)}` : ''}: ${o.manualPay.status === 'pending' ? '<a href="#/admin/payments">waiting for verification</a>' : o.manualPay.by === 'Automatic (SMS)' ? '<span class="auto-ok">Paid, checked automatically</span>' : esc(o.manualPay.status)}</p>${o.manualPay.autoNote && o.manualPay.status === 'pending' ? `<p class="small low">${esc(o.manualPay.autoNote)}</p>` : ''}` : ''}
        ${EXT ? EXT.courierLine(o) : o.courier ? `<p class="small">Steadfast · consignment ${esc(o.courier.consignmentId)} · tracking ${esc(o.courier.tracking)}</p>` : ''}
        <label>Status <select id="st-${esc(o.id)}" data-a-change="order-status" data-id="${esc(o.id)}">${STATUSES.map((st) => `<option ${st === o.status ? 'selected' : ''}>${st}</option>`).join('')}</select></label>
        <div class="row wrap">
          <a class="btn ghost small" href="#/invoice/${esc(o.id)}" target="_blank" rel="noopener">Invoice</a>
          ${['Owner', 'Manager'].includes(role()) ? `<button class="btn ghost small danger" data-a="order-del" data-id="${esc(o.id)}">Delete</button>` : ''}
          ${wa ? `<details class="wa-menu"><summary class="btn small wa-btn">WhatsApp customer</summary><div>${waTemplates(o).map(([l, t]) => `<a href="https://wa.me/${wa}?text=${encodeURIComponent(t)}" target="_blank" rel="noopener">${l}</a>`).join('')}</div></details>` : ''}
          ${ST().steadfast.on && ST().steadfast.connected && (!o.courier || o.courier.state === 'failed') && o.delivery === 'Delivery' && o.status !== 'Delivered' ? `<button class="btn small" data-a="send-steadfast" data-id="${esc(o.id)}" ${o.manualPay && o.manualPay.status === 'pending' ? 'disabled title="Verify the payment first"' : ''}>Send to Steadfast</button>` : ''}
        </div>
      </li>`;
  }

  function orders() {
    return `<h1>Orders</h1>
      <p class="help">Change the status and the customer can see it on the Track order page.</p>
      ${EXT ? EXT.ordersTop() : ''}
      <ul class="olist">${S().orders.map(orderCard).join('') || '<li class="muted">No orders yet.</li>'}</ul>`;
  }

  function importView() {
    return `<h1>Import and export</h1>
      <p class="muted">CSV with a header row: <code>name,category,price,stock</code>. Category must be one of: ${S().categories.map((c) => c.slug).join(', ')}. Names must not contain commas.</p>
      <form class="stack" data-aform="import-csv">
        <label>Choose a CSV file <input type="file" accept=".csv,text/csv" data-a-change="csv-file"></label>
        <label>CSV content <textarea name="csv" rows="8" required>name,category,price,stock
Sample bean bag, bean-bags, 2990, 10
Sample refill, refills, 390, 25</textarea></label>
        <button class="btn small">Import products</button>
      </form>
      ${lastCsvMsg ? `<p class="notice">${esc(lastCsvMsg)}</p>` : ''}
      <p><button class="btn ghost small" data-a="export-products">Export products (CSV)</button></p>`;
  }

  function coupons() {
    return `<h1>Coupons</h1>
      <form class="inline-form" data-aform="add-coupon">
        <label>Code <input name="code" required placeholder="SUMMER15"></label>
        <label>Type <select name="type"><option value="percent">Percent off</option><option value="fixed">Fixed amount off</option><option value="ship">Free delivery</option></select></label>
        <label>Value <input name="value" type="number" min="0" value="10" required></label>
        <label>Minimum cart (৳) <input name="min" type="number" min="0" value="0" required></label>
        <button class="btn small">Add coupon</button>
      </form>
      <table><thead><tr><th scope="col">Code</th><th scope="col">Type</th><th scope="col">Value</th><th scope="col">Minimum</th><th scope="col">Status</th></tr></thead>
      <tbody>${S().coupons.map((c) => `<tr><td>${esc(c.code)}</td><td>${esc(c.type)}</td><td>${c.value}</td><td>${money(c.min)}</td>
        <td><button class="btn ghost small" data-a="toggle-coupon" data-id="${esc(c.code)}">${c.active ? 'Active: turn off' : 'Off: turn on'}</button></td></tr>`).join('')}</tbody></table>`;
  }

  function reviews() {
    const b2b = S().account.business && S().account.pending
      ? `<p>Business application from ${esc(S().account.businessName)} (${esc(S().account.email)}).</p><button class="btn small" data-a="approve-b2b">Approve business account</button>`
      : '<p class="muted">No business applications waiting.</p>';
    return `<h1>Reviews and B2B</h1>
      ${S().reviews.length ? `<div class="rv-cards">${[...S().reviews].sort((a, b) => (b.status === 'pending') - (a.status === 'pending')).map((r) => {
        const p = RL.productById(r.productId); const sh = RL.reviewShots(r);
        return `<article class="acard rv-card"><p class="rv-top"><span class="stars" aria-label="${r.rating} out of 5">${starsText(r.rating)}</span><span class="rv-st ${esc(r.status)}">${{ pending: 'Waiting', approved: 'On the store', rejected: 'Rejected' }[r.status] || esc(r.status)}</span></p>
          <p>${esc(r.text)}</p>${sh.length ? `<div class="rv-pics">${sh.map((x, k) => `<button type="button" data-action="rv-photo" data-full="${esc(RL.shotUrl(x))}" aria-label="Open photo ${k + 1}"><img src="${esc(RL.shotUrl(x, true))}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
          <p class="small muted">${esc(r.author)} · ${esc(r.at)} · ${esc(p ? p.name : r.productId)}</p>
          ${r.status === 'pending' ? `<p class="rv-act"><button class="btn small" data-a="review" data-id="${r.id}" data-status="approved">Approve</button> <button class="btn ghost small" data-a="review" data-id="${r.id}" data-status="rejected">Reject</button></p>` : ''}</article>`;
      }).join('')}</div>` : '<p class="muted">No reviews yet.</p>'}
      <h2>Business accounts</h2>${b2b}`;
  }
  const starsText = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

  function returnsView() {
    return `<h1>Returns</h1>
      ${S().returns.length ? `<table><thead><tr><th scope="col">Request</th><th scope="col">Order</th><th scope="col">Type</th><th scope="col">Reason</th><th scope="col">Status</th><th scope="col">Next step</th></tr></thead><tbody>
      ${S().returns.map((r) => `<tr><td>${esc(r.id)}</td><td>${esc(r.orderId)}</td><td>${esc(r.type)}</td><td>${esc(r.reason)}</td><td>${esc(r.status)}</td>
        <td>${RETURN_NEXT[r.status] ? `<button class="btn small" data-a="return-next" data-id="${esc(r.id)}">Mark ${RETURN_NEXT[r.status].toLowerCase()}</button>` : 'Closed'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No return requests yet.</p>'}`;
  }

  function purchasing() {
    return `<h1>Purchase orders and suppliers</h1>
      <div class="two">
        <form class="stack" data-aform="add-supplier"><h2>Add supplier</h2>
          <label>Name <input name="name" required></label><label>Contact <input name="contact"></label><button class="btn small">Add supplier</button></form>
        <form class="stack" data-aform="create-po"><h2>New purchase order</h2>
          <label>Supplier <select name="supplier">${S().suppliers.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label>
          <label>Product option <select name="variant">${allVariants().map((v) => `<option value="${esc(v.id)}">${esc(v.label)}</option>`).join('')}</select></label>
          <label>Quantity <input name="qty" type="number" min="1" value="10" required></label>
          <label>Unit cost (৳) <input name="cost" type="number" min="0" value="0" required></label>
          <button class="btn small">Create purchase order</button></form>
      </div>
      <table><thead><tr><th scope="col">PO</th><th scope="col">Supplier</th><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
      <tbody>${S().purchaseOrders.map((po) => `<tr><td>${esc(po.id)}</td><td>${esc(po.supplier)}</td><td>${esc(po.item)}</td><td>${po.qty}</td><td>${esc(po.status)}</td>
        <td>${po.status === 'Ordered' ? `<button class="btn small" data-a="po-receive" data-id="${esc(po.id)}">Mark received</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No purchase orders yet.</td></tr>'}</tbody></table>`;
  }

  function posView() {
    return `<h1>POS (in-person sale)</h1>
      <p class="muted">Demo only. A real POS needs the device vendor’s SDK and the owner’s hardware.</p>
      <form class="inline-form" data-aform="pos-sale">
        <label>Product option <select name="variant">${allVariants().map((v) => `<option value="${esc(v.id)}">${esc(v.label)}</option>`).join('')}</select></label>
        <label>Quantity <input name="qty" type="number" min="1" value="1" required></label>
        <button class="btn small">Record sale</button>
      </form>
      ${lastReceipt ? `<pre class="receipt">${esc(lastReceipt)}</pre>` : ''}`;
  }

  function giftcardsView() {
    return `<h1>Gift cards</h1>
      <form class="inline-form" data-aform="issue-gift">
        <label>Amount (৳) <input name="amount" type="number" min="100" value="1000" required></label>
        <button class="btn small">Issue gift card</button>
      </form>
      <table><thead><tr><th scope="col">Code</th><th scope="col">Initial</th><th scope="col">Balance</th><th scope="col">Created</th></tr></thead>
      <tbody>${S().giftCards.map((g) => `<tr><td>${esc(g.code)}</td><td>${money(g.initial)}</td><td>${money(g.balance)}</td><td>${esc(g.createdAt)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">None yet.</td></tr>'}</tbody></table>`;
  }

/* ---------- visitor report ---------- */
  const dhakaDay = (back) => new Date(Date.now() + 6 * 36e5 - (back || 0) * 864e5).toISOString().slice(0, 10);
  let rep = null;
  const REP_K = [['today', 'Today', 0, 0], ['yday', 'Yesterday', 1, 1], ['7', 'Last 7 days', 6, 0], ['30', 'Last 30 days', 29, 0]];
  function repSet(k) { const r = REP_K.find((x) => x[0] === k) || REP_K[2]; rep = { k: r[0], from: dhakaDay(r[2]), to: dhakaDay(r[3]), data: null }; RL.render(); }
  const SRCN = { fb_ad: 'Facebook ads', other_ad: 'Other ads', fb: 'Facebook and Instagram posts', google: 'Google search', direct: 'Direct (typed or saved link)', other: 'Other websites', '': 'Not recorded' };
  const mins = (n) => { n = Math.round(Number(n) || 0); return n < 60 ? `${n} sec` : `${Math.floor(n / 60)} min ${n % 60 ? (n % 60) + ' sec' : ''}`.trim(); };
  const pct = (a, b) => (b ? (Math.round((a / b) * 1000) / 10).toString().replace(/\.0$/, '') + '%' : '0%');
  const dayName = (d) => new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const whenBd = (t) => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  const itemsText = (l) => (l || []).map((i) => `${i.name}${i.label && i.label !== 'Standard' ? ` (${i.label})` : ''} × ${i.qty}`).join(', ');
  function repLoad() {
    if (rep.busy) return; const r = rep; r.busy = true;
    BEa().visitReport(r.from, r.to).then((d) => { r.data = d; }).catch((e) => { r.err = e.message; }).then(() => { r.busy = false; if (rep === r && /analytics/.test(location.hash)) RL.render(); });
  }
  function analytics() {
    if (!rep) rep = { k: '7', from: dhakaDay(6), to: dhakaDay(0), data: null };
    const bar = `<div class="rep-bar no-print"><div class="tabs-row">${REP_K.map(([k, l]) => `<button class="btn ${rep.k === k ? '' : 'ghost'} small" data-a="rep-range" data-k="${k}">${l}</button>`).join('')}</div>
      <div class="rep-own"><label>From <input id="rep-from" type="date" value="${rep.from}" max="${dhakaDay(0)}"></label><label>To <input id="rep-to" type="date" value="${rep.to}" max="${dhakaDay(0)}"></label><button class="btn ghost small" data-a="rep-go">Show</button></div></div>`;
    const head = `<div class="ahead"><h1>Visitor report</h1>${rep.data ? '<div class="row wrap no-print"><button class="btn small" data-a="rep-print">Save as PDF</button><button class="btn ghost small" data-a="rep-csv">Download for Excel</button></div>' : ''}</div>`;
    if (!BEa()) return head + '<p class="notice">The visitor report works on the live site.</p>';
    if (rep.err) return head + bar + (rep.err === 'NEEDS_V9' ? '<p class="notice bad">One step left: the database needs the v9 update. Supabase → SQL Editor → run supabase/v9_visitors.sql. Counting starts after that.</p>' : `<p class="notice bad">${esc(rep.err)} <button class="link" data-a="rep-again">Try again</button></p>`);
    if (!rep.data) { repLoad(); return head + bar + '<p class="loading">Preparing the report…</p>'; }
    return head + bar + repBody(rep.data, rep.from, rep.to);
  }
  function repBody(d, from, to) {
    const t = d.totals; const ad = d.sources.filter((x) => /_ad$/.test(x.src)).reduce((a, x) => a + x.visits, 0);
    const tile = (l, v, sub) => `<div class="rt"><span>${l}</span><b>${v}</b><small>${sub || '&nbsp;'}</small></div>`;
    const steps = [['Visited the store', t.visits], ['Looked at a product', t.viewed], ['Added to cart or tapped Buy now', t.cart], ['Started checkout', t.checkout], ['Placed an order', t.orders]];
    const days = []; for (let x = new Date(from + 'T12:00:00Z'), e = new Date(to + 'T12:00:00Z'); x <= e; x = new Date(+x + 864e5)) { const k = x.toISOString().slice(0, 10); days.push(d.days.find((y) => y.day === k) || { day: k, visits: 0, ads: 0, orders: 0 }); }
    const top = Math.max(1, ...days.map((x) => x.visits)); const every = Math.ceil(days.length / 8);
    const srcTag = (x) => `<span class="srctag">${esc(SRCN[x.src] || SRCN[''])}${x.campaign ? ' · ' + esc(x.campaign) : ''}</span>`;
    const wa = (ph) => { const n = String(ph || '').replace(/\D/g, '').slice(-10); return n.length === 10 ? '880' + n : ''; };
    const none = '<p class="muted">Nobody in this period.</p>';
    return `<p class="rep-period">${from === to ? dayName(from) : dayName(from) + ' to ' + dayName(to)} · cancelled orders and staff visits are not counted${d.since ? '' : '. Counting has just started, so check back after some visits.'}</p>
      <div class="rts">${tile('Visitors', t.visitors, `${t.visits} visit${t.visits === 1 ? '' : 's'}`)}${tile('From ads', ad, pct(ad, t.visits) + ' of visits')}${tile('Organic (no ad)', t.visits - ad, pct(t.visits - ad, t.visits) + ' of visits')}${tile('Average time', mins(t.secs).replace(' min', 'm').replace(' sec', 's'), `${t.pages} pages a visit`)}${tile('Orders', t.orders, pct(t.orders, t.visits) + ' of visits')}${tile('Sales', money(t.sales), t.orders ? money(Math.round(t.sales / t.orders)) + ' an order' : '')}</div>
      ${days.length > 1 ? `<section class="acard"><h2>Visits each day</h2><p class="rep-key"><i class="k-ad"></i>From ads<i class="k-or"></i>Organic</p><div class="rdays" role="img" aria-label="${days.map((x) => `${dayName(x.day)}: ${x.visits} visits, ${x.ads} from ads`).join('. ')}">${days.map((x, i) => `<div title="${dayName(x.day)}: ${x.visits} visits, ${x.ads} from ads, ${x.orders} orders"><em>${days.length <= 14 && x.visits ? x.visits : ''}</em><span class="or" style="height:${((x.visits - x.ads) / top) * 120}px"></span><span class="ad" style="height:${(x.ads / top) * 120}px"></span><small>${i % every === 0 ? dayName(x.day) : '&nbsp;'}</small></div>`).join('')}</div></section>` : ''}
      <section class="acard"><h2>From visit to order</h2><div class="rfun">${steps.map(([l, n], i) => `<div><span>${l}</span><div><i style="width:${t.visits ? Math.max(n ? 1.5 : 0, (n / t.visits) * 100) : 0}%"></i></div><b>${n}</b><small>${i ? pct(n, t.visits) : ''}</small></div>`).join('')}</div>
        <p class="help">${t.visits - t.orders} visit${t.visits - t.orders === 1 ? '' : 's'} ended without an order. ${t.checkout - t.orders} of them left during checkout.</p></section>
      <section class="acard"><h2>Where visitors come from</h2><div class="scroll-x"><table class="rtab"><thead><tr><th scope="col">Source</th><th scope="col">Visits</th><th scope="col">Average time</th><th scope="col">Checkout</th><th scope="col">Orders</th><th scope="col">Order rate</th><th scope="col">Sales</th></tr></thead><tbody>${d.sources.map((x) => `<tr><td>${esc(SRCN[x.src] || x.src)}</td><td>${x.visits}</td><td>${mins(x.secs)}</td><td>${x.checkout}</td><td>${x.orders}</td><td>${pct(x.orders, x.visits)}</td><td>${money(x.sales)}</td></tr>`).join('') || '<tr><td colspan="7">No visits yet.</td></tr>'}</tbody></table></div>
        ${d.campaigns.length ? `<h3>Facebook ads, by campaign</h3><div class="scroll-x"><table class="rtab"><thead><tr><th scope="col">Campaign</th><th scope="col">Visits</th><th scope="col">Average time</th><th scope="col">Checkout</th><th scope="col">Orders</th><th scope="col">Order rate</th><th scope="col">Sales</th></tr></thead><tbody>${d.campaigns.map((x) => `<tr><td>${esc(x.campaign || 'No campaign name')}</td><td>${x.visits}</td><td>${mins(x.secs)}</td><td>${x.checkout}</td><td>${x.orders}</td><td>${pct(x.orders, x.visits)}</td><td>${money(x.sales)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        <details class="more no-print"><summary>Make sure Facebook ads are counted as ads</summary><p class="small">Facebook does not tell a website whether a click was an ad or a normal post. In Ads Manager, open the ad, find <b>URL parameters</b> and paste this. Without it, ad visits appear under "Facebook and Instagram posts".</p><p><code class="rcode">${esc(AD_TAG)}</code> <button type="button" class="link small" data-a="copy" data-text="${esc(AD_TAG)}">Copy</button></p></details></section>
      <section class="acard"><h2>Left during checkout <span class="muted">${d.left.length}</span></h2><p class="help">They typed their mobile number but did not order. A call or WhatsApp often brings them back.</p>
        ${d.left.length ? `<ul class="rppl">${d.left.map((x) => `<li><div><b>${esc(x.name || 'No name')}</b> <a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>${x.status === 'contacted' ? ' <span class="srctag">Called</span>' : ''}<p>${esc(itemsText(x.items))}</p><small>${esc(whenBd(x.at))}${x.secs ? ` · ${mins(x.secs)} on the site` : ''}</small> ${srcTag(x)}</div><div class="rp-r">${Number(x.total) ? `<strong>${money(Number(x.total))}</strong>` : ''}${wa(x.phone) ? `<a class="btn small wa-btn no-print" href="https://wa.me/${wa(x.phone)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></li>`).join('')}</ul>` : none}</section>
      <section class="acard"><h2>Bought <span class="muted">${d.buyers.length}</span></h2>
        ${d.buyers.length ? `<ul class="rppl">${d.buyers.map((x) => `<li><div><b>${esc(x.name || 'Customer')}</b> <a href="tel:${esc(x.phone)}">${esc(x.phone)}</a><p>${esc(itemsText(x.items))}</p><small>${esc(x.id)} · ${esc(whenBd(x.at))}${x.secs ? ` · ${mins(x.secs)} on the site` : ''} · ${esc(x.status)}</small> ${srcTag(x)}</div><div class="rp-r"><strong>${money(x.total)}</strong></div></li>`).join('')}</ul>` : none}</section>
      <p class="help">Visitors who never type a name or number cannot be identified, so they are counted but not named.</p>`;
  }
  const AD_TAG = 'utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}';
  function repCsv() {
    const d = rep && rep.data; if (!d) return; const q = (x) => { let t = String(x == null ? '' : x); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }; const L = [];
    const add = (...r) => L.push(r.map(q).join(',')); const t = d.totals;
    add('Visitor report', rep.from, rep.to); L.push(''); add('Visitors', 'Visits', 'Average seconds', 'Started checkout', 'Orders', 'Sales (BDT)'); add(t.visitors, t.visits, t.secs, t.checkout, t.orders, t.sales); L.push('');
    add('Source', 'Visits', 'Average seconds', 'Checkout', 'Orders', 'Sales (BDT)'); d.sources.forEach((x) => add(SRCN[x.src] || x.src, x.visits, x.secs, x.checkout, x.orders, x.sales)); L.push('');
    add('Facebook ad campaign', 'Visits', 'Average seconds', 'Checkout', 'Orders', 'Sales (BDT)'); d.campaigns.forEach((x) => add(x.campaign || 'No campaign name', x.visits, x.secs, x.checkout, x.orders, x.sales)); L.push('');
    add('Day', 'Visits', 'From ads', 'Orders'); d.days.forEach((x) => add(x.day, x.visits, x.ads, x.orders)); L.push('');
    add('Left during checkout', 'Phone', 'Items', 'Total (BDT)', 'Source', 'Campaign', 'When'); d.left.forEach((x) => add(x.name, "'" + x.phone, itemsText(x.items), x.total, SRCN[x.src] || '', x.campaign, whenBd(x.at))); L.push('');
    add('Bought', 'Phone', 'Order', 'Items', 'Total (BDT)', 'Status', 'Source', 'Campaign', 'When'); d.buyers.forEach((x) => add(x.name, "'" + x.phone, x.id, itemsText(x.items), x.total, x.status, SRCN[x.src] || '', x.campaign, whenBd(x.at)));
    downloadFile(`relaxo-visitors-${rep.from}-to-${rep.to}.csv`, 'text/csv', '\ufeff' + L.join('\n'));
  }

  /* ---------- homepage lists: chosen and ordered by hand ---------- */
  const HL = {
    best: { flag: 'bestSeller', rank: 'bestRank', name: 'Best Selling Products', note: 'You decide what the homepage shows under Best Selling Products, and in which order. These products also get the HOT tag.', none: 'No products chosen, so the homepage hides this section. Add some below.' },
    arrivals: { flag: 'newPick', rank: 'newRank', name: 'New arrivals', note: 'You decide what the homepage shows in the New arrivals tab, and in which order. It shows up to 12.', none: 'Nothing chosen, so the store shows your 8 newest products by itself. Add products below to choose them yourself.' },
    popular: { flag: 'popPick', rank: 'popRank', name: 'Popular products', note: 'You decide what the homepage shows in the Popular products tab, and in which order. It shows up to 12.', none: 'Nothing chosen, so the store fills this tab by itself. Add products below to choose them yourself.' },
  };
  const hlAll = (k) => S().products.filter((p) => p[HL[k].flag]).sort((a, b) => (a[HL[k].rank] || 999) - (b[HL[k].rank] || 999));
  function hlSave(k, l) { l.forEach((p, i) => { p[HL[k].rank] = i + 1; }); if (RL.save()) RL.render(); }
  function hlView(k) {
    const c = HL[k], l = hlAll(k), rest = S().products.filter((p) => !p[c.flag]);
    const row = (p, r) => `<li class="${p.hidden ? 'is-hidden' : ''}"><span class="pthumb">${pic(p)}</span><div class="pinfo"><strong>${esc(p.name)}${p.hidden ? ' <span class="hidtag">Hidden</span>' : ''}</strong><span class="small muted">${money(RL.priceSpan(p).min)}</span></div><div class="pact">${r}</div></li>`;
    const mv = (p, i, d) => `<button class="btn ghost small" data-a="hl-move" data-k="${k}" data-id="${p.id}" data-d="${d}" ${(d < 0 ? i : i < l.length - 1) ? '' : 'disabled'} aria-label="Move ${esc(p.name)} ${d < 0 ? 'up' : 'down'}">${d < 0 ? '↑' : '↓'}</button>`;
    return `<h1>${c.name}</h1><p class="help">${c.note} Changes save by themselves.</p>
      <h2>On the homepage <span class="muted">${l.length}</span></h2>
      ${l.length ? `<ul class="plist best">${l.map((p, i) => row(p, `${mv(p, i, -1)}${mv(p, i, 1)}<button class="btn ghost small danger" data-a="hl-off" data-k="${k}" data-id="${p.id}">Remove</button>`)).join('')}</ul>` : `<p class="notice">${c.none}</p>`}
      ${rest.length ? `<h2>Add more</h2><ul class="plist best">${rest.map((p) => row(p, `<button class="btn small" data-a="hl-on" data-k="${k}" data-id="${p.id}">Add</button>`)).join('')}</ul>` : ''}`;
  }

  function emailView() {
    return `<h1>Email and webhooks</h1>
      <p class="muted">Emails and webhooks are simulated. Nothing is sent. Real sending needs the owner’s email provider and endpoint.</p>
      <h2>Email templates</h2>
      <table><thead><tr><th scope="col">Template</th><th scope="col">Status</th></tr></thead><tbody>${S().emailTemplates.map((t) => `<tr><td>${esc(t.name)}</td><td><button class="btn ghost small" data-a="toggle-email" data-id="${t.key}">${t.enabled ? 'On: turn off' : 'Off: turn on'}</button></td></tr>`).join('')}</tbody></table>
      <h3>Email log (simulated)</h3>
      <ul class="log">${S().emailLog.slice(0, 15).map((e) => `<li>${esc(e.at.slice(0, 16))} · ${esc(e.template)} → ${esc(e.to)} · ${esc(e.status)}</li>`).join('') || '<li class="muted">Nothing yet. Place an order to see one.</li>'}</ul>
      <h2>Webhooks</h2>
      <table><thead><tr><th scope="col">URL</th><th scope="col">Event</th><th scope="col">Action</th></tr></thead><tbody>${S().webhooks.map((w) => `<tr><td>${esc(w.url)}</td><td>${esc(w.event)}</td><td><button class="btn ghost small" data-a="test-webhook" data-id="${w.id}">Send test (simulated)</button></td></tr>`).join('')}</tbody></table>
      <form class="inline-form" data-aform="add-webhook">
        <label>URL (https) <input name="url" type="url" required placeholder="https://"></label>
        <label>Event <select name="event"><option>order.created</option><option>order.status_changed</option><option>review.created</option><option>*</option></select></label>
        <button class="btn small">Add webhook</button>
      </form>
      <ul class="log">${S().webhookLog.slice(0, 10).map((w) => `<li>${esc(w.at.slice(0, 16))} · ${esc(w.event)} → ${esc(w.url)} · ${esc(w.status)}</li>`).join('')}</ul>`;
  }

  function reportsView() {
    return `<h1>Reports and exports</h1>
      <p><button class="btn small" data-a="export-orders">Orders (CSV)</button> <button class="btn ghost small" data-a="export-sales">Sales by day (CSV)</button> <button class="btn ghost small" data-a="export-customers">Customers (CSV)</button></p>
      <p class="muted">Exports are generated in this browser from the demo data.</p>`;
  }

  /* photos added before v39 have no small copy: make light copies once, the shop data then points to them */
  const oldPhotos = () => { const t = JSON.stringify([S().products, S().categories, S().site, S().landings]); return [...new Set(t.match(/https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/media\/(products|categories|posters|landing)\/[A-Za-z0-9_-]+\.(jpg|jpeg|png)/g) || [])]; };
  async function lightenPhotos(el) {
    const l = oldPhotos(); if (!l.length || !(RL.BE && RL.BE.role)) return; el.disabled = true; const map = {}; let n = 0;
    for (const u of l) {
      el.textContent = `Working… ${++n} of ${l.length}`;
      try {
        const b = await (await fetch(u)).blob(); const d = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
        map[u] = await RL.storeImage(d, u.split('/media/')[1].split('/')[0]);
      } catch (e) { console.warn('photo skipped', u, e); }
    }
    const swap = (v) => (typeof v === 'string' ? map[v] || v : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
    ['products', 'categories', 'site', 'landings'].forEach((k) => { if (S()[k]) S()[k] = swap(S()[k]); });
    RL.save(); flashAdmin = `<p class="notice">${Object.keys(map).length} of ${l.length} photos are now light.</p>`; RL.render();
  }
  function backupView() {
    return `<h1>Backup and migration</h1>
      <p><button class="btn small" data-a="backup">Download backup (JSON)</button></p>
      ${RL.BE && RL.BE.role && oldPhotos().length ? `<h2>Make old photos light</h2><p class="help">${oldPhotos().length} photos were added before the store learned to make small copies. This makes the pages open faster. The photos look the same.</p><p><button class="btn small" data-a="light-photos">Make photos light</button></p>` : ''}
      <form class="stack" data-aform="restore-form">
        <label>Restore from a backup file <input type="file" accept="application/json,.json" data-a-change="restore-file"></label>
      </form>
      ${RL.BE ? '' : `<h2>Migration steps (demo)</h2>
      <ol>
        <li>Export products from the old store as CSV, with name, category, price and stock columns.</li>
        <li>Map the old categories to the store categories.</li>
        <li>Use Import and export to load the file, then check the skipped-row messages.</li>
        <li>Owner reviews the sample results and approves before go-live.</li>
      </ol>
      <p><button class="btn ghost small" data-a="reset">Reset demo data to samples</button></p>`}`;
  }

  function aiView() {
    return `<h1>AI tools (demo)</h1>
      <p class="notice">These are template generators for the demo, not an AI model. Connect an AI provider on the server before using real drafts. Review all text before publishing.</p>
      <div class="two">
        <form class="stack" data-aform="ai-desc"><h2>Product description</h2>
          <label>Product <select name="pid">${S().products.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>
          <label>Tone <select name="tone"><option value="warm">Warm</option><option value="simple">Simple</option><option value="premium">Premium</option></select></label>
          <button class="btn small">Draft description</button></form>
        <form class="stack" data-aform="ai-faq"><h2>FAQ draft</h2>
          <label>Topic <select name="topic"><option value="delivery">Delivery time</option><option value="returns">Returns</option><option value="payment">Payment</option><option value="pickup">Store pickup</option></select></label>
          <button class="btn small">Draft FAQ</button></form>
      </div>
      <form class="stack" data-aform="ai-summary"><h2>Sales summary</h2><button class="btn ghost small">Summarise sales and questions</button></form>
      ${lastAi ? `<h2>Draft output</h2><pre class="receipt">${esc(lastAi)}</pre>` : ''}`;
  }

  function staffView() {
    return `<h1>Staff and integrations</h1>
      <h2>Staff</h2>
      <form class="inline-form" data-aform="add-staff">
        <label>Name <input name="name" required></label>
        ${BEa() ? '<label>Email <input name="email" type="email" required></label>' : ''}
        <label>Role <select name="role">${Object.keys(PERMS).map((r) => `<option>${r}</option>`).join('')}</select></label>
        <button class="btn small">Add staff</button>
      </form>
      <ul class="olist">${S().staff.map((s) => `<li class="acard"><strong>${esc(s.name)}</strong> · ${esc(s.role)}${s.email ? ` · <span class="small">${esc(s.email)}</span>` : ''}${BEa() && role() === 'Owner' && s.email && s.email !== BEa().email ? ` <button class="btn ghost small danger" data-a="staff-remove" data-email="${esc(s.email)}">Remove</button>` : ''}</li>`).join('')}</ul>
      ${BEa() ? '<p class="help">Only the Owner can add or remove staff. New staff create their own password on the sign-in page.</p>' : ''}
      <h2>Integrations</h2>
      <p class="muted">Keys and secrets are added on the server, never in the browser. None of these is connected in the demo.</p>
      <table><thead><tr><th scope="col">Service</th><th scope="col">Purpose</th><th scope="col">Status</th><th scope="col">Owner needs to provide</th></tr></thead>
      <tbody>${INTEGRATIONS.map(([a, b, c]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td>Not connected (demo)</td><td>${esc(c)}</td></tr>`).join('')}</tbody></table>`;
  }

  function seoView() {
    return `<h1>SEO and sitemap</h1>
      <p class="muted">Product pages carry title, description and structured data. The demo uses # links; for search engines, production needs clean web paths (see the README).</p>
      <form class="inline-form" data-aform="sitemap">
        <label>Site address (https) <input name="base" type="url" value="https://example.com" required></label>
        <button class="btn small">Generate sitemap</button>
      </form>
      ${lastSitemap ? `<p><button class="btn ghost small" data-a="download-sitemap">Download sitemap.xml</button></p><pre class="receipt">${esc(lastSitemap)}</pre>` : ''}`;
  }


  /* ---------- easy editor (no code needed) ---------- */
  function editor() {
    const st = S().site;
    const sh = st.show;
    return `<div class="ahead"><h1>Easy editor</h1><a class="btn ghost small" href="/" target="_blank" rel="noopener">View store</a></div>
      <p class="help">Change what customers see. Each box has its own Save button. Changes show on the store straight away.</p>


      <section class="acard"><h2>Homepage posters</h2>
        <p class="help">These change by themselves every few seconds. Add a photo to show it instead of the drawing. Best size: wide photo, about 1600 × 700.</p>
        ${st.slides.map((sl, i) => `<form class="poster" data-aform="slide-save" data-i="${i}">
          <div class="poster-prev" style="background:${esc(sl.bg)}${sl.image ? `;background-image:url('${esc(sl.image)}')` : ''}"><span>${esc(sl.title || 'Poster ' + (i + 1))}</span></div>
          <div class="poster-fields">
            <p class="poster-no">Poster ${i + 1} of ${st.slides.length}</p>
            <label>Small text above title <input name="kicker" value="${esc(sl.kicker)}"></label>
            <label>Title <input name="title" value="${esc(sl.title)}" required></label>
            <label>Short line <input name="text" value="${esc(sl.text)}"></label>
            <div class="two-col"><label>Button text <input name="cta" value="${esc(sl.cta)}"></label>
              <label>Button opens <select name="link">${linkOptions(sl.link)}</select></label></div>
            <div class="two-col"><label>Background colour <input type="color" name="bg" value="${esc(sl.bg)}"></label>
              <label>Drawing (when no photo) <select name="kind">${['classic', 'reading', 'gaming', 'kids', 'lounge', 'office'].map((k) => `<option ${k === sl.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
            <div class="row wrap">
              <label class="upload">${sl.image ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" data-a-change="slide-image" data-i="${i}" hidden></label>
              ${sl.image ? `<button type="button" class="btn ghost small" data-a="slide-noimg" data-i="${i}">Remove photo</button>` : ''}
            </div>
            <div class="row wrap">
              <button class="btn small">Save poster</button>
              <button type="button" class="btn ghost small" data-a="slide-move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move poster ${i + 1} up">↑ Up</button>
              <button type="button" class="btn ghost small" data-a="slide-move" data-i="${i}" data-d="1" ${i === st.slides.length - 1 ? 'disabled' : ''} aria-label="Move poster ${i + 1} down">↓ Down</button>
              <button type="button" class="btn ghost small danger" data-a="slide-del" data-i="${i}" ${st.slides.length < 2 ? 'disabled' : ''}>Delete</button>
            </div>
          </div>
        </form>`).join('')}
        <button class="btn small" data-a="slide-add">+ Add a poster</button>
      </section>

      <section class="acard"><h2>Homepage sections</h2>
        <form class="stack" data-aform="site-show">
          <p class="help">Untick a section to hide it from the homepage.</p>
          ${[['categories', 'Top visited categories'], ['best', 'Best Selling Products'], ['all', 'All products (with tabs)'], ['trust', 'Customer reviews'], ['business', 'Business accounts banner']].map(([k, l]) => `<label class="check"><input type="checkbox" name="${k}" ${sh[k] ? 'checked' : ''}> ${l}</label>`).join('')}
          <button class="btn small">Save sections</button>
        </form>
      </section>

      <section class="acard"><h2>Contact details and footer</h2>
        <form class="stack" data-aform="site-contact">
          <label>Phone <input name="phone" type="tel" value="${esc(st.phone)}"></label>
          <label>Email <input name="email" type="email" value="${esc(st.email)}"></label>
          <label>Address <input name="address" value="${esc(st.address)}"></label>
          <label>Facebook page link <input name="facebook" type="url" value="${esc(st.facebook)}" placeholder="https://facebook.com/..."></label>
          <label>WhatsApp number <input name="whatsapp" type="tel" value="${esc(st.whatsapp)}" placeholder="8801XXXXXXXXX"></label>
          <label>About text in footer <textarea name="about" rows="2" maxlength="140">${esc(st.about)}</textarea></label>
          <p class="help">One short line looks best, about 10 to 15 words.</p>
          <button class="btn small">Save contact details</button>
        </form>
      </section>

      <section class="acard"><h2>Logos: payments and social</h2>
        <p class="help">Payment logos show in the footer as "We accept" and under the Buy now button. WhatsApp and Facebook logos show on the footer buttons. Download the official logos from each company's brand or merchant page, then add them here. Until then, simple icons and the names in each brand colour are shown.</p>
        <div class="paylogo-list">${[['bkash', 'bKash'], ['nagad', 'Nagad'], ['rocket', 'Rocket'], ['whatsapp', 'WhatsApp'], ['facebook', 'Facebook']].map(([k, l]) => { const src = (st.payLogos || {})[k]; return `<div class="paylogo-row"><span class="paylogo-prev">${src ? `<img src="${esc(src)}" alt="${l}">` : `<b class="pay-badge pay-${k}">${l}</b>`}</span><label class="btn ghost small upload">${src ? 'Change' : 'Add'} ${l} logo<input type="file" accept="image/*" data-a-change="paylogo" data-k="${k}" hidden></label>${src ? `<button type="button" class="link small" data-a="paylogo-del" data-k="${k}">Remove</button>` : ''}</div>`; }).join('')}</div>
      </section>

      <section class="acard"><h2>Live chat</h2>
        <form class="stack" data-aform="site-chat">
          <label class="check"><input type="checkbox" name="online" ${st.chatOnline ? 'checked' : ''}> Staff are online (customers see "Online now")</label>
          <label>Welcome message <input name="greeting" value="${esc(st.chatGreeting)}"></label>
          <button class="btn small">Save chat settings</button>
        </form>
      </section>`;
  }

  /* ---------- categories ---------- */
  function categoriesView() {
    const list = S().categories;
    const count = (slug) => S().products.filter((p) => p.category === slug).length;
    return `<div class="ahead"><h1>Categories</h1></div>
      <p class="help">Categories appear in the menu, the shop filter and the homepage. Type to rename (it saves when you leave the box). Use the arrows to change the order.</p>
      <ul class="clist">${list.map((c, i) => {
        const n = count(c.slug);
        return `<li class="acard">
          <div class="cthumb">${c.image ? `<img src="${esc(c.image)}" alt="">` : '<span>No photo</span>'}</div>
          <div class="cfields">
            <label>Name <input value="${esc(c.name)}" data-a-change="cat-field" data-slug="${esc(c.slug)}" data-field="name"></label>
            <label>Bangla name <input lang="bn" value="${esc(c.nameBn || '')}" data-a-change="cat-field" data-slug="${esc(c.slug)}" data-field="nameBn"></label>
            <p class="small muted">${n} product${n === 1 ? '' : 's'} · <a href="#/shop?cat=${esc(c.slug)}" target="_blank" rel="noopener">View on store</a></p>
            <div class="row wrap">
              <label class="upload small">${c.image ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" data-a-change="cat-image" data-slug="${esc(c.slug)}" hidden></label>
              <button class="btn ghost small" data-a="cat-move" data-slug="${esc(c.slug)}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(c.name)} up">↑</button>
              <button class="btn ghost small" data-a="cat-move" data-slug="${esc(c.slug)}" data-d="1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(c.name)} down">↓</button>
            </div>
            <div class="row wrap">
              ${n ? `<label class="small">Move its products to <select data-move-for="${esc(c.slug)}">${list.filter((x) => x.slug !== c.slug).map((x) => `<option value="${esc(x.slug)}">${esc(x.name)}</option>`).join('')}</select></label>` : ''}
              <button class="btn ghost small danger" data-a="cat-del" data-slug="${esc(c.slug)}" ${list.length < 2 ? 'disabled' : ''}>Delete category</button>
            </div>
          </div>
        </li>`;
      }).join('')}</ul>
      <section class="acard"><h2>Add a category</h2>
        <form class="stack" data-aform="cat-add">
          <label>Name <input name="name" required placeholder="For example: Sofa bean bags"></label>
          <label>Bangla name (optional) <input name="nameBn" lang="bn"></label>
          <button class="btn small">Add category</button>
        </form>
      </section>`;
  }

  /* ---------- products: list and step-by-step form ---------- */
  function products(args) {
    const mode = (args && args[0]) || '';
    if (mode === 'new') return productForm(null);
    if (mode === 'edit') return productForm(S().products.find((p) => p.id === args[1]));
    const samples = S().products.filter((p) => /^Sample (copy|bundle)/.test(p.description || '')).length;
    return `<div class="ahead"><h1>Products</h1><div class="row wrap"><a class="btn ghost" href="#/admin/bulk">Bulk upload</a><a class="btn" href="#/admin/products/new">+ Add product</a></div></div>
      ${samples ? `<p class="notice">${samples} sample products are still in the shop. <button class="btn ghost small danger" data-a="remove-samples">Delete all sample products</button></p>` : ''}
      <div class="pfilter">
        <label class="sr" for="pf-q">Search products</label><input id="pf-q" type="search" placeholder="Search by name" data-a-input="filter-products">
        <label class="sr" for="pf-c">Category</label><select id="pf-c" data-a-input="filter-products"><option value="">All categories</option>${S().categories.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('')}</select>
      </div>
      <p class="help">${S().products.length} products. Tap Edit to change photos, price or stock. You can also change the price right here. Hide takes a product off the store and keeps everything saved; Show brings it back.</p>
      <ul class="plist">${S().products.map((p) => {
        const stock = p.variants.reduce((a, v) => a + v.stock, 0);
        return `<li class="${p.hidden ? 'is-hidden' : ''}" data-name="${esc(p.name.toLowerCase())}" data-cat="${esc(p.category)}">
          <a class="pthumb" href="#/admin/products/edit/${p.id}">${pic(p)}</a>
          <div class="pinfo">
            <strong>${esc(p.name)}${p.hidden ? ' <span class="hidtag">Hidden</span>' : ''}</strong>
            <span class="small muted">${esc((S().categories.find((c) => c.slug === p.category) || {}).name || p.category)} · <span class="${stock <= 5 ? 'low' : ''}">${stock} in stock</span>${p.images && p.images.length ? '' : ' · <span class="low">No photo</span>'}</span>
            ${isMulti(p) ? `<span class="small"><b>${money(RL.priceSpan(p).min)}${RL.priceSpan(p).max > RL.priceSpan(p).min ? ' – ' + money(RL.priceSpan(p).max) : ''}</b> · ${p.variants.map((v) => esc(v.label)).join(', ')}</span>` : `<label class="price-edit">৳ <input class="narrow" type="number" min="1" value="${p.price}" data-a-change="price" data-id="${p.id}" aria-label="Price for ${esc(p.name)}"></label>`}
          </div>
          <div class="pact"><a class="btn small" href="#/admin/products/edit/${p.id}">Edit</a><button class="btn ghost small" data-a="product-hide" data-id="${p.id}">${p.hidden ? 'Show' : 'Hide'}</button><button class="btn ghost small danger" data-a="product-del" data-id="${p.id}">Delete</button></div>
        </li>`;
      }).join('')}</ul>`;
  }

  /* Products with sizes or colours: each one is a row with its own price and stock. */
  const isMulti = (p) => p.variants.length > 1 || p.variants.some((v) => v.size || v.color);
  function vRow(v) {
    const color = v.color || (!v.size && v.label && v.label !== 'Standard' ? v.label : '');
    const known = !color || COLOR_PRESETS.some(([n]) => n === color);
    const p = v.id && S().products.find((x) => x.variants.includes(v));
    return `<div class="vrow" data-vid="${esc(v.id || '')}" data-hex="${esc(v.hex || '')}">
      <label>Size <input data-f="size" value="${esc(v.size || '')}" placeholder="XXL" maxlength="24"></label>
      <label>Colour <select data-f="color"><option value="">None</option>${known ? '' : `<option selected>${esc(color)}</option>`}${COLOR_PRESETS.map(([n]) => `<option ${n === color ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label>Price (৳) <input data-f="price" type="number" min="1" inputmode="numeric" value="${v.price || (p ? p.price : '') || ''}"></label>
      <label>Regular (৳) <input data-f="was" type="number" min="1" inputmode="numeric" value="${v.compareAt || (p && !v.price ? p.compareAt : '') || ''}" placeholder="Optional"></label>
      <label>Stock <input data-f="stock" type="number" min="0" inputmode="numeric" value="${v.stock == null ? '' : v.stock}"></label>
      <button type="button" class="vdel" data-a="vrow-del" aria-label="Remove this size">✕</button></div>`;
  }
  function readRows(f, id, old, errs) {
    const out = []; const seen = new Set(); const used = new Set();
    [...f.querySelectorAll('.vrow')].forEach((r, i) => {
      const g = (k) => r.querySelector(`[data-f="${k}"]`).value.trim();
      const size = g('size'), color = g('color'), price = parseInt(g('price'), 10), was = parseInt(g('was'), 10), stock = parseInt(g('stock'), 10);
      const n = `Row ${i + 1}${size ? ' (' + size + ')' : ''}`;
      if (!size && !color) errs.push(`${n}: type a size or choose a colour.`);
      if (!(price > 0)) errs.push(`${n}: type a price above 0.`);
      if (!(stock >= 0)) errs.push(`${n}: type the stock (0 or more).`);
      const label = [size, color].filter(Boolean).join(' · ');
      if (label && seen.has(label.toLowerCase())) errs.push(`${n}: ${label} is there twice.`);
      seen.add(label.toLowerCase());
      let vid = r.dataset.vid;
      if (!vid) { const base = `${id}-${slugify(label)}`; vid = base; let k = 2; while (used.has(vid) || (old && old.variants.some((x) => x.id === vid))) vid = base + '-' + k++; }
      used.add(vid);
      const preset = COLOR_PRESETS.find(([c]) => c === color);
      out.push({ id: vid, label: label || 'Standard', size, color, hex: color ? (preset ? preset[1] : r.dataset.hex || '#8A8A8A') : '#D9C8A9', price, compareAt: was > price ? was : null, stock: Math.max(0, stock || 0) });
    });
    if (!out.length) errs.push('Add at least one size.');
    // Bigger prices need the database to know about size prices, or it would refuse those orders.
    if (BEa() && RL.serverV < 8 && new Set(out.map((v) => v.price)).size > 1) errs.push('Different prices for each size need the v8 database update first. Supabase → SQL Editor → run supabase/v8_size_prices.sql.');
    return out;
  }
  function productForm(p) {
    const multi = !!p && isMulti(p);
    const key = p ? p.id : 'new';
    if (draft.key !== key) draft = { key, images: p && p.images ? p.images.slice() : [] };
    return `<p><a href="#/admin/products">← Back to products</a></p>
      <h1>${p ? 'Edit product' : 'Add a product'}</h1>
      <form class="pform" data-aform="product-save" data-id="${p ? p.id : ''}" novalidate>
        <section class="acard"><h2>1. Photos</h2>
          <p class="help">Add up to 6 photos. The first photo is the main one. Phone photos are fine: they are made smaller automatically.</p>
          <div id="draft-photos" class="draft-photos"></div>
          <label class="upload">+ Add photos<input type="file" accept="image/*" multiple data-a-change="product-photos" hidden></label>
        </section>
        <section class="acard"><h2>2. Name and category</h2>
          <label>Product name <input name="name" required value="${esc(p ? p.name : '')}" placeholder="For example: Gummy bean bag XXL, grey"></label>
          <label>Category <select name="category">${S().categories.map((c) => `<option value="${esc(c.slug)}" ${p && p.category === c.slug ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
          <p class="help">Need a new category? <a href="#/admin/categories">Add one here</a>.</p>
        </section>
        <section class="acard"><h2>3. Price, sizes and stock</h2>
          <div class="vmode">
            <label class="check"><input type="radio" name="vmode" value="one" data-a-change="vmode" ${multi ? '' : 'checked'}> One price, no sizes to choose</label>
            <label class="check"><input type="radio" name="vmode" value="many" data-a-change="vmode" ${multi ? 'checked' : ''}> Customer chooses a size (or colour)</label>
          </div>
          <div class="vbox" data-v="one" ${multi ? 'hidden' : ''}>
            <div class="two-col">
              <label>Selling price (৳) <input name="price" type="number" min="1" inputmode="numeric" value="${p ? p.price : ''}"></label>
              <label>Regular price (৳, optional) <input name="compareAt" type="number" min="1" inputmode="numeric" value="${p && p.compareAt ? p.compareAt : ''}"></label>
            </div>
            <label>How many do you have? <input name="stock" type="number" min="0" inputmode="numeric" value="${p ? p.variants.reduce((a, v) => a + v.stock, 0) : ''}"></label>
          </div>
          <div class="vbox" data-v="many" ${multi ? '' : 'hidden'}>
            <p class="help">One row for each size. Give every size its own price: the price on the store changes when the customer picks a size. Leave colour empty if there is only one.</p>
            <div id="vrows">${(multi ? p.variants : []).map(vRow).join('')}</div>
            <p class="vadd"><span>Add a size:</span>${['S', 'M', 'L', 'XL', 'XXL', 'XXXL'].map((z) => `<button type="button" class="btn ghost small" data-a="vrow-add" data-size="${z}">${z}</button>`).join('')}<button type="button" class="btn ghost small" data-a="vrow-add" data-size="">Other</button></p>
          </div>
          <p class="help">Fill in the regular price to show a discount badge, for example −15%. The shop stops selling a size when its stock reaches 0.</p>
        </section>
        <section class="acard"><h2>4. Description</h2>
          <label>Description <textarea name="description" rows="4" placeholder="A few friendly lines about this bean bag">${esc(p ? p.description : '')}</textarea></label>
        </section>
        <section class="acard"><h2>5. Materials and details</h2>
          <label>Materials <textarea name="materials" rows="3" placeholder="Outer cover: Velvet&#10;Filling: EPS beads">${esc(p ? p.materials || '' : '')}</textarea></label>
          <label>Product details <textarea name="details" rows="5" placeholder="Weight: 5 kg&#10;Height: 36 inches&#10;Washable: Yes, cover only">${esc(p ? p.details || '' : '')}</textarea></label>
          <p class="help">Just type, one item on each line. A line like "Weight: 5 kg" becomes a neat table row. Leave a box empty to hide that part.</p>
        </section>
        <section class="acard"><h2>6. On the store</h2>
          <label class="check"><input type="checkbox" name="bestSeller" ${p && p.bestSeller ? 'checked' : ''}> Show it in Best Selling Products on the homepage, with the HOT tag</label>
          <label class="check"><input type="checkbox" name="hidden" ${p && p.hidden ? 'checked' : ''}> Hide this product from the store</label>
        </section>
        <div id="pform-errors" class="notice bad" hidden tabindex="-1"></div>
        <div class="savebar"><button class="btn">Save product</button><a class="btn ghost" href="#/admin/products">Cancel</a></div>
      </form>`;
  }
  function drawDraft() {
    const box = document.getElementById('draft-photos');
    if (!box) return;
    box.innerHTML = draft.images.length ? draft.images.map((src, i) => `<figure><img src="${esc(src)}" alt="Photo ${i + 1}">${i === 0 ? '<span class="main">Main</span>' : `<button type="button" class="link" data-a="draft-first" data-i="${i}">Make main</button>`}<button type="button" class="x" data-a="draft-remove" data-i="${i}" aria-label="Remove photo ${i + 1}">✕</button></figure>`).join('') : '<p class="muted small">No photos yet. The store shows a drawing until you add one.</p>';
  }


  /* ---------- bulk upload ---------- */
  let bulk = { rows: [], photos: [], fileName: '', busy: false, log: '' };
  const COLS = [
    ['name', 'Product name (required)', 'Gummy bean bag XXL, berry'],
    ['category', 'Category name (required)', 'Bean bags'],
    ['price', 'Selling price in ৳ (required)', '4490'],
    ['regular_price', 'Regular price in ৳, to show a discount (optional)', '5290'],
    ['stock', 'How many in stock (required)', '10'],
    ['description', 'Description (optional)', 'XXL size, faux leather, washable cover'],
    ['best_seller', 'yes to show the HOT tag (optional)', 'yes'],
    ['photos', 'Photo file names, separated by | (optional)', 'gummy-1.jpg|gummy-2.jpg'],
  ];
  function csvParse(text) {
    const sep = text.indexOf('\t') !== -1 && text.split('\n')[0].indexOf('\t') !== -1 ? '\t' : ',';
    const rows = []; let row = []; let cur = ''; let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  }
  const keyOf = (h) => String(h || '').toLowerCase().trim().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '')
    .replace(/^(product_)?name$/, 'name').replace(/^(sale_|selling_)?price.*/, (m) => (/regular|old|compare/.test(m) ? 'regular_price' : 'price'))
    .replace(/^(regular|old|compare).*/, 'regular_price').replace(/^colou?rs?.*/, 'colours').replace(/^(stock|qty|quantity).*/, 'stock')
    .replace(/^(best|hot).*/, 'best_seller').replace(/^(photo|image|picture).*/, 'photos').replace(/^desc.*/, 'description').replace(/^cat.*/, 'category');
  const baseName = (f) => slugify(String(f).toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[-_ ]?\d+$/, ''));
  function parseColours(txt) {
    return String(txt || '').split(/[;,|\n]/).map((x) => x.trim()).filter(Boolean).map((x) => {
      const m = x.match(/^(.*?)[\s:=-]+(\d+)$/);
      const label = (m ? m[1] : x).trim(); const stock = m ? parseInt(m[2], 10) : 0;
      const preset = COLOR_PRESETS.find(([n]) => n.toLowerCase() === label.toLowerCase());
      return { label: preset ? preset[0] : label.replace(/\b\w/g, (c) => c.toUpperCase()), hex: preset ? preset[1] : '#8A8A8A', stock };
    });
  }
  function bulkCheck(table) {
    if (!table.length) return [];
    const head = table[0].map(keyOf);
    if (!head.includes('name') || !head.includes('price')) {
      return [{ line: 1, errors: ['The first row must be the column titles, with at least "name", "category" and "price". Download the template to start.'] }];
    }
    const cats = S().categories;
    return table.slice(1).map((cells, i) => {
      const r = {}; head.forEach((h, k) => { r[h] = String(cells[k] == null ? '' : cells[k]).trim(); });
      const errors = []; const notes = [];
      const name = r.name;
      const price = parseInt(String(r.price).replace(/[^\d]/g, ''), 10);
      const cmp = parseInt(String(r.regular_price || '').replace(/[^\d]/g, ''), 10);
      if (!name) errors.push('Name is empty.');
      if (!(price > 0)) errors.push('Price must be a number above 0.');
      const catText = r.category || '';
      const cat = cats.find((c) => c.name.toLowerCase() === catText.toLowerCase() || c.slug === slugify(catText));
      if (!catText) errors.push('Category is empty.');
      else if (!cat) notes.push(`New category "${catText}" will be created.`);
      const oldColours = parseColours(r.colours);
      let stock = parseInt(String(r.stock || '').replace(/[^\d]/g, ''), 10);
      if (!(stock >= 0) && oldColours.length) stock = oldColours.reduce((a, c) => a + c.stock, 0);
      if (!(stock >= 0)) errors.push('Stock is empty. Type how many you have, for example 10.');
      const existing = name ? S().products.find((p) => p.name.toLowerCase() === name.toLowerCase()) : null;
      if (existing) notes.push(isMulti(existing) ? 'Already in the shop with sizes: its sizes, prices and stock stay as they are.' : 'Already in the shop: it will be updated.');
      return {
        line: i + 2, name, price, compareAt: cmp > price ? cmp : null, catText, catSlug: cat ? cat.slug : slugify(catText),
        colours: [], stock: stock >= 0 ? stock : 0, description: r.description || '', bestSeller: /^(y|yes|true|1|hot)$/i.test(r.best_seller || ''),
        photoNames: String(r.photos || '').split(/[|,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean), existing, errors, notes,
      };
    }).filter((r) => r.name || r.errors.length > 1);
  }
  function photosFor(r) {
    const files = bulk.photos;
    if (r.photoNames.length) return r.photoNames.map((n) => files.find((f) => f.name.toLowerCase() === n || f.name.toLowerCase().replace(/\.[a-z0-9]+$/, '') === n.replace(/\.[a-z0-9]+$/, ''))).filter(Boolean);
    const want = slugify(r.name);
    return files.filter((f) => baseName(f.name) === want).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }
  function bulkPreview() {
    if (!bulk.rows.length) return '<p class="muted">Your products will show here for checking before anything is saved.</p>';
    const ok = bulk.rows.filter((r) => !r.errors.length);
    return `<h2>Check your products</h2>
      <p class="help">${bulk.fileName ? esc(bulk.fileName) + ': ' : ''}${bulk.rows.length} rows · <strong>${ok.length} ready</strong>${bulk.rows.length - ok.length ? ` · <span class="low">${bulk.rows.length - ok.length} need fixing</span> (fix them in your sheet and upload it again, or import the ready ones now)` : ''}</p>
      <ul class="bulk-list">${bulk.rows.map((r) => { const ph = photosFor(r).length; return `<li class="${r.errors.length ? 'bad' : ''}">
        <div><strong>${esc(r.name || '(no name)')}</strong><span class="small muted">Row ${r.line} · ${esc(r.catText || '—')} · ${r.price > 0 ? money(r.price) : '—'}${r.compareAt ? ' <s>' + money(r.compareAt) + '</s>' : ''}</span>
        <span class="small">Stock ${r.stock} · ${ph} photo${ph === 1 ? '' : 's'}${r.bestSeller ? ' · HOT' : ''}</span></div>
        <div class="small">${r.errors.map((e) => `<p class="low">✕ ${esc(e)}</p>`).join('')}${r.notes.map((n) => `<p class="muted">${esc(n)}</p>`).join('')}${!r.errors.length && !r.notes.length ? '<p class="ok">✓ Ready</p>' : ''}</div>
      </li>`; }).join('')}</ul>`;
  }
  function bulkView() {
    const ready = bulk.rows.filter((r) => !r.errors.length).length;
    return `<div class="ahead"><h1>Bulk upload</h1><a class="btn ghost small" href="#/admin/products">Back to products</a></div>
      <p class="help">Add many products at once from Excel, Google Sheets or a CSV file, with their photos. Nothing is saved until you press Import.</p>
      <section class="acard"><h2>1. Get the template</h2>
        <p class="help">Open it in Excel or Google Sheets and fill one row per product. Keep the first row (the column titles).</p>
        <button type="button" class="btn ghost small" data-a="bulk-template">Download the template</button>
        <details class="more"><summary>What goes in each column</summary><ul class="cols">${COLS.map(([k, d, ex]) => `<li><code>${k}</code> ${esc(d)}${ex ? ` <span class="muted">e.g. ${esc(ex)}</span>` : ''}</li>`).join('')}</ul>
        <p class="help">Category names must match your categories (${esc(S().categories.map((c) => c.name).join(', '))}). A new name creates a new category.</p></details>
      </section>
      <section class="acard"><h2>2. Upload your sheet</h2>
        <label class="upload">Choose Excel or CSV file<input type="file" accept=".csv,.xlsx,.xls,text/csv" data-a-change="bulk-file" hidden></label>
        <details class="more"><summary>Or paste rows copied from Excel</summary>
          <textarea id="bulk-paste" rows="6" placeholder="Copy the cells including the title row, then paste here"></textarea>
          <button type="button" class="btn ghost small" data-a="bulk-paste">Check pasted rows</button></details>
      </section>
      <section class="acard"><h2>3. Add photos (optional)</h2>
        <p class="help">Choose all the photos at once. Name each file like the product, for example <code>gummy-bean-bag-xxl-berry-1.jpg</code>, <code>-2.jpg</code>…, or list the file names in the <code>photos</code> column.</p>
        <label class="upload">Choose photos<input type="file" accept="image/*" multiple data-a-change="bulk-photos" hidden></label>
        <p class="small">${bulk.photos.length ? `${bulk.photos.length} photos chosen.` : 'No photos chosen.'}</p>
      </section>
      <section class="acard" id="bulk-preview">${bulkPreview()}</section>
      <section class="acard"><h2>4. Import</h2>
        <button type="button" class="btn" data-a="bulk-import" ${ready && !bulk.busy ? '' : 'disabled'}>${bulk.busy ? 'Importing…' : `Import ${ready} product${ready === 1 ? '' : 's'}`}</button>
        <p class="small" id="bulk-log">${esc(bulk.log)}</p>
      </section>`;
  }
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      sc.onload = () => resolve(window.XLSX); sc.onerror = () => reject(new Error('Could not open Excel files right now. Save the sheet as CSV and try again.'));
      document.head.appendChild(sc);
    });
  }
  async function bulkImport() {
    const rows = bulk.rows.filter((r) => !r.errors.length);
    if (!rows.length || bulk.busy) return;
    bulk.busy = true; RL.render();
    const log = (t) => { bulk.log = t; const el = document.getElementById('bulk-log'); if (el) el.textContent = t; };
    let made = 0; let updated = 0; let photoFails = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      log(`Saving ${i + 1} of ${rows.length}: ${r.name}…`);
      if (!S().categories.some((c) => c.slug === r.catSlug)) S().categories.push({ slug: r.catSlug, name: r.catText, nameBn: '', image: '' });
      const imgs = [];
      for (const f of photosFor(r).slice(0, 6)) {
        try { imgs.push(await RL.storeImage(await resizeImage(f, 900), 'products')); } catch (e) { photoFails++; }
      }
      const old = r.existing && S().products.includes(r.existing) ? r.existing : null;
      const id = old ? old.id : nextProductId();
      const keep = (label) => { const v = old && old.variants.find((x) => x.label === label); return v ? v.id : `${id}-${slugify(label)}`; };
      const sized = !!old && isMulti(old); // sizes and their prices are kept; edit them in the product itself
      const variants = sized ? old.variants : [{ id: (old && old.variants.length === 1) ? old.variants[0].id : keep('Standard'), label: 'Standard', hex: '#D9C8A9', stock: r.stock }];
      const data = { name: r.name, category: r.catSlug, price: r.price, compareAt: r.compareAt, bestSeller: r.bestSeller, variants };
      if (sized) { data.price = old.price; data.compareAt = old.compareAt; }
      if (r.description) data.description = r.description;
      if (old) { Object.assign(old, data); if (imgs.length) old.images = imgs; updated++; }
      else {
        let slug = slugify(r.name); let k = 2;
        while (S().products.some((p) => p.slug === slug)) slug = slugify(r.name) + '-' + k++;
        S().products.push(Object.assign({ id, slug, rating: 0, reviewCount: 0, tags: [r.catSlug], description: r.description || '', images: imgs }, data));
        made++;
      }
    }
    RL.save();
    if (RL.BE && RL.BE.flushNow) { log('Saving to the shop…'); await RL.BE.flushNow(); }
    bulk = { rows: [], photos: [], fileName: '', busy: false, log: '' };
    flashAdmin = `<p class="notice">Done: ${made} product${made === 1 ? '' : 's'} added${updated ? `, ${updated} updated` : ''}.${photoFails ? ` ${photoFails} photo${photoFails === 1 ? '' : 's'} could not be uploaded; add them from Edit.` : ''} <a href="#/shop" target="_blank" rel="noopener">See the shop</a></p>`;
    go('#/admin/products');
  }

  /* ---------- live chat inbox ---------- */
  function support(args) {
    const sessions = [...new Set(S().chat.map((m) => m.sessionId))]
      .map((sid) => ({ sid, last: S().chat.filter((m) => m.sessionId === sid).slice(-1)[0] }))
      .sort((a, b) => (b.last.at > a.last.at ? 1 : -1));
    const sel = args && args[0] && sessions.some((x) => x.sid === args[0]) ? args[0] : (adminChat && sessions.some((x) => x.sid === adminChat) ? adminChat : '');
    const online = S().site.chatOnline;
    const who = (sid) => { const m = S().chatMeta[sid] || {}; return m.name || ('Visitor ' + sid.slice(-4).toUpperCase()); };
    const fmt = (iso) => { try { const d = new Date(iso); return d.toLocaleDateString() === new Date().toLocaleDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(); } catch (e) { return ''; } };
    if (sel) {
      const meta = S().chatMeta[sel] || (S().chatMeta[sel] = { name: '', phone: '', seen: '' });
      meta.seen = new Date().toISOString();
      RL.save();
    }
    const msgs = sel ? S().chat.filter((m) => m.sessionId === sel) : [];
    const meta = sel ? S().chatMeta[sel] : {};
    const quick = ['Thanks for messaging Relaxo! How can I help?', 'Delivery inside Dhaka takes 1–2 days.', 'Please share your full address and mobile number.', 'Your order is confirmed. Thank you!'];
    return `<div class="ahead"><h1>Live chat</h1>
        <label class="switch"><input type="checkbox" data-a-change="chat-online" ${online ? 'checked' : ''}><span>${online ? 'You are online' : 'You are offline'}</span></label></div>
      <p class="help">New messages appear here by themselves. When you are offline, customers get an automatic reply.</p>
      ${!sessions.length ? '<p class="muted">No chats yet. Open the store in another tab and send a message to try it.</p>' : `
      <div class="chatbox ${sel ? 'has-sel' : ''}">
        <ul class="convos">${sessions.map(({ sid, last }) => { const u = unreadFor(sid); return `<li><a href="#/admin/support/${esc(sid)}" ${sid === sel ? 'aria-current="true"' : ''}>
          <span class="cname">${esc(who(sid))}${u ? ` <b class="ubadge">${u}</b>` : ''}</span>
          <span class="ctime">${fmt(last.at)}</span>
          <span class="clast">${last.from === 'agent' ? 'You: ' : ''}${esc(last.text.slice(0, 70))}</span></a></li>`; }).join('')}</ul>
        <div class="convo">${sel ? `
          <div class="convo-head"><a class="back-link" href="#/admin/support">← All chats</a><strong>${esc(who(sel))}</strong>${meta.phone ? `<a href="tel:${esc(meta.phone)}">${esc(meta.phone)}</a>` : ''}</div>
          <div class="convo-log" id="convo-log">${msgs.map((m) => `<p class="bub ${m.from}">${esc(m.text)}<time>${m.from === 'agent' ? 'You' : m.from === 'bot' ? 'Auto reply' : esc(who(sel))} · ${fmt(m.at)}</time></p>`).join('')}</div>
          <div class="quick">${quick.map((q) => `<button type="button" class="qchip" data-a="quick-reply" data-text="${esc(q)}">${esc(q)}</button>`).join('')}</div>
          <form class="reply" data-aform="chat-reply">
            <input type="hidden" name="session" value="${esc(sel)}">
            <label class="sr" for="reply-text">Reply</label><textarea id="reply-text" name="text" rows="2" required placeholder="Type your reply"></textarea>
            <button class="btn">Send</button>
          </form>
          <p><button type="button" class="link small" data-a="draft-reply" data-text="${esc(([...msgs].reverse().find((m) => m.from === 'customer') || {}).text || '')}">Suggest a reply (demo)</button></p>` : '<p class="muted pick">Choose a chat on the left.</p>'}</div>
      </div>`}`;
  }


  /* ---------- store settings ---------- */
  function settingsView() {
    const st = ST();
    const box = (title, inner, form) => `<section class="acard"><h2>${title}</h2><form class="stack" data-aform="${form}">${inner}<button class="btn small">Save</button></form></section>`;
    const onoff = (name, on, label) => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> ${label}</label>`;
    const sf = st.steadfast;
    return `<div class="ahead"><h1>Store settings</h1><a class="btn ghost small" href="/" target="_blank" rel="noopener">View store</a></div>
      <p class="help">Each box saves on its own. Changes apply to the store and checkout straight away.</p>
      ${box('Business', `<label>Business name <input name="businessName" required value="${esc(st.businessName)}"></label>
        <p class="help">Shown on invoices, policies and emails. Phone, email and address are in Easy editor → Contact details.</p>`, 'set-business')}

      <section class="acard"><h2>Delivery charges</h2>
        <form class="stack" data-aform="set-delivery">
          <label class="check big-switch"><input type="checkbox" name="freeAll" ${st.freeAll ? 'checked' : ''}> <span><strong>Free delivery nationwide</strong><br><span class="help">Every order ships free to every area. The charges below are kept for when you switch this off.</span></span></label>
          <div class="zones${st.freeAll ? ' dimmed' : ''}">${st.zones.map((z, i) => `<div class="zone-row">
            <label>Area <input name="zone-${i}" value="${esc(z.zone)}" required></label>
            <label>Charge (৳) <input name="fee-${i}" type="number" min="0" inputmode="numeric" value="${esc(z.fee)}" required></label>
            <label>Delivery time <input name="eta-${i}" value="${esc(z.eta || '')}" placeholder="1–2 days"></label>
            <button type="button" class="btn ghost small danger" data-a="zone-del" data-i="${i}" ${st.zones.length < 2 ? 'disabled' : ''} aria-label="Remove ${esc(z.zone)}">Remove</button>
          </div>`).join('')}</div>
          <button type="button" class="btn ghost small" data-a="zone-add">+ Add an area</button>
          <div class="two-col">
            <label>Free delivery for orders from (৳) <input name="freeOver" type="number" min="0" value="${st.freeOver || ''}" placeholder="Empty = never free"></label>
            <label>Cash-on-delivery fee (৳) <input name="codFee" type="number" min="0" value="${st.codFee || ''}" placeholder="Empty = no fee"></label>
          </div>
          ${onoff('pickup', st.pickup, 'Allow store pickup')}
          <button class="btn small">Save delivery</button>
        </form>
      </section>

      <section class="acard"><h2>Payments</h2>
        <form class="stack" data-aform="set-pay">
          <p class="help">For bKash, Nagad and Rocket, customers send money to your number and type the transaction ID. You check each one in <a href="#/admin/payments">Payment verification</a> before confirming the order. A method only shows at checkout when it is on and has a number.</p>
          ${onoff('cod', st.pay.cod.on, '<strong>Cash on delivery</strong>')}
          ${['bkash', 'nagad', 'rocket'].map((k) => { const m = st.pay[k]; const nm = { bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket' }[k]; return `<div class="paym">
            ${onoff(k + '-on', m.on, `<strong>${nm}</strong>`)}
            <div class="two-col">
              <label>${nm} number <input name="${k}-number" type="tel" inputmode="numeric" value="${esc(m.number)}" placeholder="${k === 'rocket' ? '12 digits, for example 01XXXXXXXXXX' : '01XXXXXXXXX'}"></label>
              <label>Account type <select name="${k}-type">${['Personal', 'Agent', 'Merchant'].map((t) => `<option ${t === m.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            </div></div>`; }).join('')}
          <button class="btn small">Save payments</button>
        </form>
      </section>

      <section class="acard"><h2>Returns</h2>
        <form class="stack" data-aform="set-returns">
          ${onoff('on', st.returns.on, 'Accept returns and exchanges')}
          <div class="two-col">
            <label>Return window (days after delivery) <input name="days" type="number" min="0" value="${st.returns.days}"></label>
            <label>Refunds are given as <select name="refund">${['Store credit', 'bKash', 'Nagad', 'Bank transfer', 'Cash'].map((r) => `<option ${r === st.returns.refund ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
          </div>
          <label>Who pays return delivery? <select name="shipPaidBy">${[['Customer', 'Customer'], ['Relaxo', 'The shop'], ['Depends', 'Customer, unless damaged or wrong']].map(([v, l]) => `<option value="${v}" ${v === st.returns.shipPaidBy ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Policy text (customers see this) <textarea name="policy" rows="9">${esc(st.returns.policy)}</textarea></label>
          <div class="row wrap"><button class="btn small">Save returns</button><button type="button" class="btn ghost small" data-a="policy-redraft">Rewrite the policy from these settings</button></div>
          <p class="help">The policy was drafted for you. Read it and change anything before launch. It is not legal advice.</p>
        </form>
      </section>

      ${box('Wholesale (business accounts)', `${onoff('on', st.wholesale.on, 'Offer wholesale pricing to approved business accounts')}
        <div class="two-col"><label>Minimum quantity per item <input name="minQty" type="number" min="1" value="${st.wholesale.minQty}"></label>
        <label>Discount (%) <input name="pct" type="number" min="1" max="90" value="${st.wholesale.pct}"></label></div>
        <p class="help">Approve business applications in Reviews and B2B.</p>`, 'set-wholesale')}

      ${box('Loyalty points', `${onoff('on', st.loyalty.on, 'Customers earn points on orders')}
        <div class="two-col"><label>Points earned per ৳100 spent <input name="earnPer100" type="number" min="0" step="1" value="${st.loyalty.earnPer100}"></label>
        <label>Value of 1 point (৳) <input name="pointValue" type="number" min="0.01" step="0.01" value="${st.loyalty.pointValue}"></label></div>
        <label>Minimum points before they can be used <input name="minRedeem" type="number" min="0" value="${st.loyalty.minRedeem}"></label>
        <p class="help">Example now: ৳10,000 order earns ${Math.floor(10000 / 100) * st.loyalty.earnPer100} points, worth ${money(Math.floor(Math.floor(10000 / 100) * st.loyalty.earnPer100 * st.loyalty.pointValue))}.</p>`, 'set-loyalty')}

      ${box('Gift cards', `${onoff('on', st.gift.on, 'Sell gift cards')}
        <label>Amounts customers can choose (৳, separated by commas) <input name="amounts" value="${esc(st.gift.amounts.join(', '))}"></label>
        <p class="help">See or create gift cards in Sales → Gift cards.</p>`, 'set-gift')}

      <section class="acard"><h2>Steadfast courier</h2>
        <form class="stack" data-aform="set-steadfast" autocomplete="off">
          ${onoff('on', sf.on, 'Send orders to Steadfast from the Orders page')}
          <p class="help">${sf.connected ? `Connected${sf.keyHint ? ' (key ending ' + esc(sf.keyHint) + ')' : ''}${sf.testedAt ? ', tested ' + esc(sf.testedAt) : ''}.` : 'Not connected yet.'} Find your API key and secret key in the Steadfast merchant panel, under API.</p>
          <div class="two-col">
            <label>API key <input name="apiKey" type="password" autocomplete="off" placeholder="${sf.connected ? 'Saved. Type only to replace it' : ''}"></label>
            <label>Secret key <input name="secretKey" type="password" autocomplete="off"></label>
          </div>
          ${EXT ? EXT.settingsSteadfastNote() : ''}${sf.balance != null ? `<p class="small">Steadfast balance at the last test: ${money(sf.balance)}</p>` : ''}
          <button class="btn small">Save and test connection</button>
        </form>
      </section>`;
  }

  /* ---------- manual payment verification ---------- */
  function paymentsView() {
    const pend = pendingPays();
    const done = S().orders.filter((o) => o.manualPay && o.manualPay.status !== 'pending').slice(0, 20);
    const card = (o) => { const m = o.manualPay; const dup = S().orders.filter((x) => x !== o && x.manualPay && x.manualPay.trxId === m.trxId).length; return `<li class="acard paycard">
      <div class="ohead"><strong>${esc(o.id)}</strong><span class="ototal">${money(m.amount)}</span></div>
      <p class="small">${esc(m.method)} to ${esc(m.to)} · from <a href="tel:${esc(m.sender)}">${esc(m.sender)}</a></p>
      <p class="trx">TrxID <strong>${esc(m.trxId)}</strong> <button type="button" class="link small" data-a="copy" data-text="${esc(m.trxId)}">Copy</button></p>
      ${dup ? '<p class="notice bad small">This TrxID is also on another order. Check carefully.</p>' : ''}
      <p class="small muted">${esc(o.customer.name)} · ${esc(o.customer.phone)} · ${esc(new Date(m.at).toLocaleString())}</p>
      ${m.autoNote && m.status === 'pending' ? `<p class="small low">Automatic check: ${esc(m.autoNote)}</p>` : ''}
      ${m.status === 'pending' ? `<p class="help">Open your ${esc(m.method)} app or statement. Check that ${money(m.amount)} arrived from ${esc(m.sender)} with this TrxID.</p>
      <div class="row wrap"><button class="btn small" data-a="pay-ok" data-id="${esc(o.id)}">Received: confirm order</button>
        <label class="small">Reason if not found <input data-reason="${esc(o.id)}" placeholder="For example: amount does not match"></label>
        <button class="btn ghost small danger" data-a="pay-no" data-id="${esc(o.id)}">Not received</button></div>`
      : `<p class="small ${m.status === 'verified' ? '' : 'low'}">${m.status === 'verified' ? (m.by === 'Automatic (SMS)' ? '<span class="auto-ok">Paid, checked automatically</span>' : 'Verified') : 'Rejected'}${m.by && m.by !== 'Automatic (SMS)' ? ' by ' + esc(m.by) : ''} · ${esc((m.doneAt || m.verifiedAt) ? new Date(m.doneAt || m.verifiedAt).toLocaleString() : '')}${m.reason ? ' · ' + esc(m.reason) : ''}</p>`}
    </li>`; };
    return `<h1>Payment verification</h1>
      <p class="help">Customers who pay by bKash, Nagad or Rocket appear here. ${can('alerts') ? 'With the <a href="#/admin/alerts">automatic payment check</a> on, payments are confirmed by themselves when the payment SMS arrives. ' : ''}Confirm by hand only after you see the money in your account. Confirming moves the order to "Confirmed". Rejecting tells the customer to call you.</p>
      <h2>Waiting (${pend.length})</h2>
      <ul class="olist">${pend.map(card).join('') || '<li class="muted">Nothing waiting.</li>'}</ul>
      <h2 style="margin-top:22px">Recently checked</h2>
      <ul class="olist">${done.map(card).join('') || '<li class="muted">None yet.</li>'}</ul>`;
  }

  function inboxView() {
    const items = S().inbox || [];
    const label = { b2b: 'Business application', contact: 'Contact message', newsletter: 'Newsletter sign-up', gift_request: 'Gift card request' };
    return `<h1>Messages and requests</h1>
      <p class="help">Contact messages, business applications and gift card requests from customers. Mark each one done when handled.</p>
      ${!BEa() ? '<p class="notice">Connects to the database on the live site.</p>' : ''}
      <ul class="olist">${items.map((x) => `<li class="acard ${x.status === 'done' ? 'muted' : ''}">
        <div class="ohead"><strong>${esc(label[x.kind] || x.kind)}</strong><span class="small">${esc(new Date(x.at).toLocaleString())}</span></div>
        ${Object.entries(x.data || {}).map(([k, v]) => `<p class="small"><strong>${esc(k)}:</strong> ${esc(v)}</p>`).join('')}
        <button class="btn ${x.status === 'done' ? 'ghost' : ''} small" data-a="inbox-done" data-id="${x.id}">${x.status === 'done' ? 'Mark as new' : 'Mark as done'}</button>
      </li>`).join('') || '<li class="muted">Nothing yet.</li>'}</ul>`;
  }
  function passwordView() {
    return `<h1>Change your password</h1>
      <form class="stack acard" data-aform="set-password" style="max-width:420px">
        <label>New password <input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
        <button class="btn small">Save new password</button>
      </form>`;
  }

  let custCache = null; let custLoading = false;
  function customersView() {
    if (!BEa()) return '<h1>Customers</h1><p class="notice">Customer accounts work on the live site.</p>';
    if (!custCache && !custLoading) { custLoading = true; BEa().customers().then((l) => { custCache = l; }).catch((e) => { custCache = { error: e.message }; }).then(() => { custLoading = false; if ((location.hash || '').indexOf('#/admin/customers') === 0) RL.render(); }); }
    if (!custCache) return '<h1>Customers</h1><p class="loading">Loading customers…</p>';
    if (custCache.error) { const m = custCache.error; custCache = null; return `<h1>Customers</h1><p class="notice bad">${esc(m)}</p>`; }
    const p10 = (x) => String(x || '').replace(/[^0-9]/g, '').slice(-10);
    return `<h1>Customers</h1>
      <p class="help">Every customer gets an account with their mobile number when they order. No password: on a new phone they sign in with their mobile number and one of their order numbers.</p>
      <p class="small muted">${custCache.length} customer${custCache.length === 1 ? '' : 's'} <button class="link small" data-a="cust-refresh">Refresh</button></p>
      <ul class="olist">${custCache.map((c) => { const n = S().orders.filter((o) => p10(o.customer.phone) === p10(c.phone)).length; return `<li class="acard">
        <div class="ohead"><strong>${esc(c.name || 'No name')}</strong><span class="small muted">${n} order${n === 1 ? '' : 's'}</span></div>
        <p class="small"><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>${waNum(c.phone) ? ` · <a href="https://wa.me/${waNum(c.phone)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${c.email ? ' · ' + esc(c.email) : ''}</p>
        <p class="small muted">Joined ${esc(new Date(c.created_at).toLocaleDateString())}${c.last_login ? ' · last sign-in ' + esc(new Date(c.last_login).toLocaleDateString()) : ''}</p>
      </li>`; }).join('') || '<li class="muted">No customer accounts yet. They are made when customers order.</li>'}</ul>`;
  }

  let alertCache = null; let alertLoading = false;
  function loadAlerts() {
    if (alertLoading) return; alertLoading = true;
    Promise.all([BEa().alertSettings(), BEa().alertRecent().catch(() => []), BEa().paymentsIn().catch(() => [])])
      .then(([cfg, log, pays]) => { alertCache = { cfg, log, pays }; })
      .catch((e) => { alertCache = { error: e.message }; })
      .then(() => { alertLoading = false; if ((location.hash || '').indexOf('#/admin/alerts') === 0) RL.render(); });
  }
  function alertsView() {
    const notif = 'Notification' in window ? Notification.permission : 'unsupported';
    const device = `<section class="acard"><h2>On this phone or computer</h2>
      <p class="help">The admin plays a sound and shows a pop-up when a new order arrives, while this page is open. Turn on pop-ups once on each device you use.</p>
      <div class="row wrap"><button class="btn small" data-a="notify-on" ${notif === 'granted' || notif === 'unsupported' ? 'disabled' : ''}>${notif === 'granted' ? 'Pop-ups are on' : notif === 'unsupported' ? 'Pop-ups not supported here' : 'Turn on pop-ups'}</button><button class="btn ghost small" data-a="ding">Play the sound</button></div></section>`;
    if (!BEa()) return `<h1>Alerts and auto payments</h1>${device}<p class="notice">WhatsApp, email and automatic payment checks work on the live site.</p>`;
    if (!alertCache) { loadAlerts(); return `<h1>Alerts and auto payments</h1>${device}<p class="loading">Loading settings…</p>`; }
    if (alertCache.error) { const m = alertCache.error; alertCache = null; return `<h1>Alerts and auto payments</h1>${device}<p class="notice bad">${esc(m)}</p>`; }
    const c = alertCache.cfg;
    const sb = window.RELAXO_SUPABASE || {};
    const hookUrl = (sb.url ? location.origin + '/db' : '') + '/rest/v1/rpc/sms_in';
    const headers = JSON.stringify({ apikey: sb.publishableKey || '', 'Content-Type': 'application/json' });
    const tpl = JSON.stringify({ p_secret: c.sms_secret || '', p_text: '%text%', p_from: '%from%' });
    const copy = (t) => `<button type="button" class="link small" data-a="copy" data-text="${esc(t)}">Copy</button>`;
    const saved = (k) => (c[k] ? 'Saved. Leave empty to keep it.' : '');
    return `<h1>Alerts and auto payments</h1>
      <p class="help">Get told about every new order on Telegram, WhatsApp and email, send customers an order email, and confirm bKash, Nagad and Rocket payments by themselves.</p>
      ${device}
      <form class="stack" data-aform="alerts-save">
        <section class="acard"><h2>Telegram alert to the shop (recommended)</h2>
          <label class="check"><input type="checkbox" name="tg_on" ${c.tg_on ? 'checked' : ''}> Send a Telegram message for every new order</label>
          <label>Bot token <input name="tg_token" type="password" autocomplete="off" placeholder="${saved('tg_token') || 'Looks like 123456789:AA...'}"></label>
          <label>Chat ID <input name="tg_chat" value="${esc(c.tg_chat || '')}" placeholder="For example 123456789 (several: separate with commas)"></label>
          <details class="more"><summary>How to set up (free, 3 minutes)</summary><ol class="small">
            <li>Install Telegram on the shop phone and open <strong>@BotFather</strong>. Send <strong>/newbot</strong>, give it a name (for example Relaxo Orders) and a username ending in "bot".</li>
            <li>BotFather replies with a <strong>token</strong>. Paste it in the box above.</li>
            <li>Open your new bot and tap <strong>Start</strong> (send it any message).</li>
            <li>Open <strong>@userinfobot</strong> and tap Start. It replies with your <strong>Id</strong>: paste that number as the Chat ID. Each staff member who wants alerts does steps 3 and 4 and adds their Id, separated by commas.</li>
            <li>Save, then tap <strong>Send a test</strong>.</li></ol>
            <p class="small muted">Free, no limits, arrives instantly with sound like WhatsApp.</p></details>
        </section>
        <section class="acard"><h2>WhatsApp alert to the shop</h2>
          <label class="check"><input type="checkbox" name="wa_on" ${c.wa_on ? 'checked' : ''}> Send a WhatsApp message for every new order</label>
          <label>Shop WhatsApp number <input name="wa_phone" type="tel" value="${esc(c.wa_phone || '')}" placeholder="01XXXXXXXXX"></label>
          <label>CallMeBot key <input name="wa_key" type="password" autocomplete="off" placeholder="${saved('wa_key') || 'The number the bot sends you'}"></label>
          <details class="more"><summary>How to get the key (one time, 2 minutes)</summary><ol class="small">
            <li>Open <a href="https://www.callmebot.com/blog/free-api-whatsapp-messages/" target="_blank" rel="noopener">callmebot.com WhatsApp page</a> on the shop phone and save the bot number it shows in your contacts.</li>
            <li>From the shop WhatsApp, send it: <strong>I allow callmebot to send me messages</strong></li>
            <li>The bot replies with your key. Type it in the box above and save.</li></ol>
            <p class="small muted">Free, for messages to your own number only. If the bot replies that its slots are full, it has no room for new users right now: use Telegram above instead, or try again in a day or two.</p></details>
        </section>
        <section class="acard"><h2>Emails</h2>
          <label class="check"><input type="checkbox" name="email_on" ${c.email_on ? 'checked' : ''}> Email the shop for every new order</label>
          <label>Shop email addresses <input name="admin_emails" value="${esc(c.admin_emails || '')}" placeholder="relaxobeanbag@gmail.com, another@gmail.com"></label>
          <label class="check"><input type="checkbox" name="customer_email_on" ${c.customer_email_on ? 'checked' : ''}> Email customers an order confirmation (when they give an email)</label>
          <label>Brevo API key <input name="brevo_key" type="password" autocomplete="off" placeholder="${saved('brevo_key') || 'Starts with xkeysib-'}"></label>
          <div class="two-col"><label>Send from (email) <input name="from_email" type="email" value="${esc(c.from_email || '')}" placeholder="relaxobeanbag@gmail.com"></label>
          <label>Send from (name) <input name="from_name" value="${esc(c.from_name || ST().businessName || 'Relaxo Bean Bag')}"></label></div>
          <details class="more"><summary>How to set up Brevo (free, 300 emails a day)</summary><ol class="small">
            <li>Make a free account at <a href="https://www.brevo.com" target="_blank" rel="noopener">brevo.com</a>.</li>
            <li>Settings → Senders: add your shop email and click the link Brevo emails you.</li>
            <li>Settings → SMTP and API → API keys: create a key, copy it into the box above, and save.</li></ol></details>
          <label>Website address in messages <input name="site_url" value="${esc(c.site_url || location.origin)}"></label>
        </section>
        <div class="savebar"><button class="btn">Save alert settings</button><button type="button" class="btn ghost" data-a="alerts-test">Send a test</button></div>
      </form>
      <section class="acard"><h2>Recent messages</h2>
        ${alertCache.log.length ? `<ul class="alog">${alertCache.log.map((l) => `<li><span class="ch">${esc(l.channel)}</span> ${esc(l.target || '')} ${l.order_id ? '· ' + esc(l.order_id) : ''}<br><small class="${l.status_code && l.status_code < 300 ? 'okc' : 'low'}">${l.status_code ? (l.status_code < 300 ? 'Sent' : 'Failed ' + l.status_code) : l.channel === 'error' ? esc(l.note) : 'Sending…'} · ${esc(new Date(l.at).toLocaleString())}${l.status_code >= 300 && l.reply ? ' · ' + esc(l.reply) : ''}</small></li>`).join('')}</ul>` : '<p class="muted">Nothing sent yet.</p>'}
        <button class="link small" data-a="alerts-refresh">Refresh</button>
      </section>
      <section class="acard"><h2>Automatic payment check</h2>
        <p class="help">The phone with your bKash, Nagad or Rocket SIM forwards each "money received" SMS here. When its TrxID and amount match an order, the order is marked paid by itself. Anything that does not match stays in Payment verification for you to check.</p>
        <ol class="small steps">
          <li>On that Android phone, install the free app <a href="https://github.com/bogkonstantin/android_income_sms_gateway_webhook" target="_blank" rel="noopener">Incoming SMS to URL forwarder</a> (on Google Play as "SMS to URL Forwarder").</li>
          <li>Add a rule. Sender: <strong>*</strong> (or bKash, NAGAD, 16216).</li>
          <li>Webhook URL: <code>${esc(hookUrl)}</code> ${copy(hookUrl)}</li>
          <li>Headers: <code>${esc(headers)}</code> ${copy(headers)}</li>
          <li>JSON template: <code>${esc(tpl)}</code> ${copy(tpl)}</li>
          <li>Save, allow SMS permission, and turn off battery saving for the app.</li>
        </ol>
        <p class="small">The secret code in the template keeps strangers out. <button class="link small" data-a="sms-secret-new">Make a new secret code</button> (then update the app).</p>
        <h3>Payments received by SMS</h3>
        ${alertCache.pays.length ? `<ul class="alog">${alertCache.pays.map((x) => `<li><span class="ch">${esc(x.provider)}</span> ${money(x.amount)} · TrxID ${esc(x.trx_id)}${x.sender ? ' · from ' + esc(x.sender) : ''}<br><small class="${x.order_id ? 'okc' : 'muted'}">${x.order_id ? 'Matched order ' + esc(x.order_id) : 'No matching order yet'} · ${esc(new Date(x.at).toLocaleString())}</small></li>`).join('')}</ul>` : '<p class="muted">No payment SMS received yet.</p>'}
      </section>`;
  }

  const VIEWS = {
    customers: customersView, alerts: alertsView,
    inbox: inboxView, password: passwordView, bulk: bulkView,
    editor, settings: settingsView, payments: paymentsView, categories: categoriesView,
    dashboard, orders, products, import: importView, coupons, reviews, returns: returnsView, support,
    po: purchasing, pos: posView, giftcards: giftcardsView, analytics, best: () => hlView('best'), arrivals: () => hlView('arrivals'), popular: () => hlView('popular'), email: emailView, reports: reportsView,
    backup: backupView, ai: aiView, staff: staffView, seo: seoView,
  };

  /* ---------- actions ---------- */
  function setOrderStatus(id, status) {
    const o = S().orders.find((x) => x.id === id);
    if (!o || o.status === status) return;
    const prev = o.status;
    if (status === 'Cancelled' && prev !== 'Cancelled') o.items.forEach((it) => { const v = findVariant(it.variantId); if (v) v.stock += it.qty; });
    if (prev === 'Cancelled' && status !== 'Cancelled') o.items.forEach((it) => { const v = findVariant(it.variantId); if (v) v.stock -= it.qty; });
    o.status = status;
    if (status !== 'Cancelled' && !o.timeline.some((t) => t.status === status)) o.timeline.push({ status, at: today() });
    if (status === 'Shipped') RL.queueEmail('shipping_update', o.customer.email || o.customer.phone, `Order ${o.id} shipped`);
    RL.fireWebhook('order.status_changed', { orderId: o.id, status });
    RL.save();
    flashAdmin = `<p class="notice">Order ${esc(o.id)} set to ${esc(status)}.</p>`;
  }

  function importCsv(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return 'Add a header row and at least one product row.';
    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idx = (k) => header.indexOf(k);
    if ([idx('name'), idx('category'), idx('price'), idx('stock')].some((i) => i < 0)) return 'The header must include name, category, price and stock.';
    const valid = [];
    const errors = [];
    lines.slice(1).forEach((line, i) => {
      const c = line.split(',').map((x) => x.trim());
      const name = c[idx('name')];
      const cat = c[idx('category')];
      const price = parseInt(c[idx('price')], 10);
      const stock = parseInt(c[idx('stock')], 10);
      const row = i + 2;
      if (!name) errors.push(`Row ${row}: name is empty.`);
      else if (!catSlugs().includes(cat)) errors.push(`Row ${row}: unknown category "${cat}".`);
      else if (!(price > 0)) errors.push(`Row ${row}: price must be more than 0.`);
      else if (!(stock >= 0)) errors.push(`Row ${row}: stock must be 0 or more.`);
      else valid.push({ name, cat, price, stock });
    });
    valid.forEach((v) => {
      const id = nextProductId();
      S().products.push({
        id, slug: v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + id.toLowerCase(),
        name: v.name, category: v.cat, price: v.price, compareAt: null, rating: 0, reviewCount: 0, tags: [v.cat],
        description: 'Imported sample product. Replace with approved copy.',
        variants: [{ id: id + '-std', label: 'Standard', hex: '#D9C8A9', stock: v.stock }], bestSeller: false,
      });
    });
    RL.save();
    return `Imported ${valid.length} product(s).` + (errors.length ? ' Skipped: ' + errors.join(' ') : '');
  }

  function sitemapXml(base) {
    const root = base.replace(/\/$/, '');
    const paths = ['/', '/shop', '/bundles', '/gift-cards', '/business']
      .concat(S().products.map((p) => '/product/' + p.slug))
      .concat(RD.CAMPAIGNS.map((c) => '/campaign/' + c.slug))
      .concat(Object.keys(RD.POLICIES).map((k) => '/policy/' + k));
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      paths.map((p) => `  <url><loc>${esc(root + p)}</loc></url>`).join('\n') + '\n</urlset>';
  }

  function draftReply(text) {
    return `Hello, thank you for your message about "${text.slice(0, 80)}". [Demo draft: staff must check the order before sending.] Please share your order number so we can check the status for you.`;
  }

  const savedFlash = (what) => { flashAdmin = `<p class="notice">${esc(what)} saved. <a href="/" target="_blank" rel="noopener">View store</a></p>`; };
  const ACT = {
    async 'order-del'(el) {
      const o = S().orders.find((x) => x.id === el.dataset.id);
      if (!o) return;
      const restock = o.status !== 'Cancelled' && o.status !== 'Delivered';
      if (!await ask(`Delete order ${o.id} (${o.customer.name}, ${money(o.total)})? This cannot be undone.${restock ? ' Its items go back into stock.' : ''}`, 'Delete order')) return;
      try { if (BEa()) await BEa().deleteOrder(o.id); } catch (e) { RL.toast(e.message); return; }
      if (restock) o.items.forEach((it) => { const v = findVariant(it.variantId); if (v) v.stock += it.qty; });
      S().orders = S().orders.filter((x) => x !== o);
      RL.save();
      flashAdmin = `<p class="notice">Order ${esc(o.id)} deleted.</p>`;
      RL.render();
    },
    'paylogo-del'(el) { const m = Object.assign({}, S().site.payLogos); delete m[el.dataset.k]; S().site.payLogos = m; RL.save(); RL.render(); },
    reload() { location.reload(); },
    'cust-refresh'() { custCache = null; RL.render(); },
    'alerts-refresh'() { alertCache = null; RL.render(); },
    async 'alerts-test'() { try { RL.toast(await BEa().alertTest()); setTimeout(() => { alertCache = null; RL.render(); }, 4000); } catch (e) { RL.toast(e.message); } },
    async 'sms-secret-new'() {
      if (!await ask('Make a new secret code? The SMS app stops working until you paste the new template into it.', 'Make new code')) return;
      const b = new Uint8Array(18); crypto.getRandomValues(b);
      try { await BEa().saveAlertSettings({ sms_secret: [...b].map((x) => x.toString(16).padStart(2, '0')).join('') }); alertCache = null; RL.render(); } catch (e) { RL.toast(e.message); }
    },
    async 'notify-on'() { try { await Notification.requestPermission(); } catch (e) { /* ignore */ } RL.render(); },
    ding() { ding(); },
    async 'admin-logout'() { sessionStorage.removeItem(ROLE_KEY); if (BEa()) await BEa().signOut(); location.hash = '#/admin'; RL.render(); },
    'bulk-template'() {
      const head = COLS.map((c) => c[0]).join(',');
      const ex1 = ['Gummy bean bag XXL, berry', S().categories[0] ? S().categories[0].name : 'Bean bags', '4490', '5290', '8', 'XXL size, faux leather', 'yes', ''];
      const ex2 = ['Bean bag refill 5 kg', (S().categories.find((c) => /refill/i.test(c.name)) || S().categories[0] || { name: 'Refills' }).name, '690', '', '25', 'EPS beads', '', ''];
      const q = (v) => (/[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v);
      downloadFile('relaxo-products-template.csv', 'text/csv', '\ufeff' + [head, ex1.map(q).join(','), ex2.map(q).join(',')].join('\n'));
    },
    'bulk-paste'() {
      const t = (document.getElementById('bulk-paste') || {}).value || '';
      bulk.rows = bulkCheck(csvParse(t)); bulk.fileName = 'Pasted rows'; RL.render();
    },
    'bulk-import'() { bulkImport(); },
    'bag-sit'() { bagSit(); },
    'login-mode'(el) { const e = document.querySelector('.gate-form [name=email]'); if (e) loginEmail = e.value.trim(); loginMode = el.dataset.m; flashAdmin = ''; RL.render(); },
    async 'inbox-done'(el) {
      const be = BEa(); const id = +el.dataset.id;
      const item = (S().inbox || []).find((x) => x.id === id); if (!item) return;
      item.status = item.status === 'done' ? 'new' : 'done';
      if (be) { const { error } = await be.sb.from('submissions').update({ status: item.status }).eq('id', id); if (error) RL.toast('Not saved: ' + error.message); }
      RL.render();
    },
    async 'staff-remove'(el) {
      if (!await ask(`Remove ${el.dataset.email} from the staff list? They will no longer be able to open the admin.`)) return;
      try { await BEa().removeStaff(el.dataset.email); S().staff = S().staff.filter((x) => x.email !== el.dataset.email); RL.render(); } catch (e) { RL.toast(e.message); }
    },
    async 'remove-samples'() {
      const n = S().products.filter((p) => /^Sample (copy|bundle)/.test(p.description || '')).length;
      if (!n) return RL.toast('There are no sample products left.');
      if (!await ask(`Delete all ${n} sample products? Your own products are kept.`, 'Delete samples')) return;
      S().products = S().products.filter((p) => !/^Sample (copy|bundle)/.test(p.description || ''));
      RL.save(); flashAdmin = `<p class="notice">${n} sample products deleted.</p>`; RL.render();
    },
    'admin-menu'() { menuOpen = !menuOpen; const side = document.querySelector('.admin'); if (side) side.classList.toggle('menu-open', menuOpen); },
    'slide-add'() {
      S().site.slides.push({ kicker: '', title: 'New poster', text: '', cta: 'Shop now', link: '#/shop', bg: '#1D2B4F', kind: 'classic', image: '' });
      RL.save(); savedFlash('New poster'); RL.render();
    },
    'slide-move'(el) {
      const i = +el.dataset.i, j = i + +el.dataset.d, a = S().site.slides;
      if (j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]]; RL.save(); RL.render();
    },
    async 'slide-del'(el) {
      if (S().site.slides.length < 2) return;
      if (!await ask('Delete this poster?', 'Delete')) return;
      S().site.slides.splice(+el.dataset.i, 1); RL.save(); savedFlash('Posters'); RL.render();
    },
    'slide-noimg'(el) { S().site.slides[+el.dataset.i].image = ''; RL.save(); RL.render(); },
    'cat-move'(el) {
      const a = S().categories, i = a.findIndex((c) => c.slug === el.dataset.slug), j = i + +el.dataset.d;
      if (i < 0 || j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]]; RL.save(); RL.render();
    },
    async 'cat-del'(el) {
      const slug = el.dataset.slug;
      const c = S().categories.find((x) => x.slug === slug);
      if (!c || S().categories.length < 2) return;
      const sel = document.querySelector(`[data-move-for="${slug}"]`);
      const n = S().products.filter((p) => p.category === slug).length;
      if (!await ask(n ? `Delete "${c.name}" and move its ${n} products to the chosen category?` : `Delete "${c.name}"?`)) return;
      if (n && sel) S().products.forEach((p) => { if (p.category === slug) p.category = sel.value; });
      S().categories = S().categories.filter((x) => x.slug !== slug);
      RL.save(); flashAdmin = `<p class="notice">Category "${esc(c.name)}" deleted.</p>`; RL.render();
    },
    async 'product-del'(el) {
      const p = S().products.find((x) => x.id === el.dataset.id);
      if (!p || !await ask(`Delete "${p.name}"? This cannot be undone.`, 'Delete')) return;
      S().products = S().products.filter((x) => x !== p);
      RL.save(); flashAdmin = `<p class="notice">"${esc(p.name)}" deleted.</p>`; RL.render();
    },
    'product-hide'(el) { const p = S().products.find((x) => x.id === el.dataset.id); if (!p) return; p.hidden = !p.hidden; if (!RL.save()) return; RL.toast(p.hidden ? `"${p.name}" is hidden from the store.` : `"${p.name}" is on the store again.`); RL.render(); },
    'hl-move'(el) { const k = el.dataset.k, l = hlAll(k); const i = l.findIndex((p) => p.id === el.dataset.id), j = i + Number(el.dataset.d); if (i < 0 || j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; hlSave(k, l); },
    'hl-off'(el) { const k = el.dataset.k, p = S().products.find((x) => x.id === el.dataset.id); if (p) { p[HL[k].flag] = false; p[HL[k].rank] = null; hlSave(k, hlAll(k)); } },
    'hl-on'(el) { const k = el.dataset.k, p = S().products.find((x) => x.id === el.dataset.id); if (p) { const l = hlAll(k); p[HL[k].flag] = true; hlSave(k, [...l, p]); } },
    'light-photos'(el) { lightenPhotos(el); },
    'rep-range'(el) { repSet(el.dataset.k); },
    'rep-go'() { const a = document.getElementById('rep-from').value, b = document.getElementById('rep-to').value; if (!a || !b || a > b) return RL.toast('Choose a start date and an end date.'); rep = { k: 'own', from: a, to: b, data: null }; RL.render(); },
    'rep-again'() { rep.data = null; rep.err = ''; RL.render(); },
    'rep-print'() { window.print(); },
    'rep-csv'() { repCsv(); },
    'vrow-add'(el) {
      const box = document.getElementById('vrows'); if (!box) return;
      const last = box.lastElementChild; const g = (k) => (last ? last.querySelector(`[data-f="${k}"]`).value : '');
      const f = el.closest('form'); const first = !last;
      box.insertAdjacentHTML('beforeend', vRow({ size: el.dataset.size, color: g('color'), price: first ? f.elements.price.value : '', compareAt: first ? f.elements.compareAt.value : '', stock: first && f.elements.stock.value ? f.elements.stock.value : null }));
      const r = box.lastElementChild; r.querySelector(`[data-f="${!el.dataset.size ? 'size' : 'price'}"]`).focus();
    },
    'vrow-del'(el) { el.closest('.vrow').remove(); },
    'draft-remove'(el) { draft.images.splice(+el.dataset.i, 1); drawDraft(); },
    'draft-first'(el) { const [x] = draft.images.splice(+el.dataset.i, 1); draft.images.unshift(x); drawDraft(); },
    'zone-add'() { ST().zones.push({ zone: 'New area', fee: 0, eta: '' }); RL.save(); RL.render(); },
    'zone-del'(el) { if (ST().zones.length < 2) return; ST().zones.splice(+el.dataset.i, 1); RL.save(); RL.render(); },
    async 'policy-redraft'() {
      const f = document.querySelector('form[data-aform="set-returns"]');
      if (f) readReturns(f);
      if (!await ask('Replace the policy text with a new draft from these settings?')) return;
      ST().returns.policy = RL.returnPolicyDraft(ST());
      RL.save(); savedFlash('New policy draft'); RL.render();
    },
    copy(el) { try { navigator.clipboard.writeText(el.dataset.text); RL.toast('Copied'); } catch (e) { RL.toast(el.dataset.text); } },
    'pay-ok'(el) {
      const o = S().orders.find((x) => x.id === el.dataset.id);
      if (!o || !o.manualPay) return;
      Object.assign(o.manualPay, { status: 'verified', by: role(), doneAt: new Date().toISOString(), reason: '' });
      o.paymentStatus = 'Paid (verified)';
      if (o.status === 'Placed') setOrderStatus(o.id, 'Confirmed');
      RL.queueEmail('order_confirmation', o.customer.email || o.customer.phone, `Payment received for ${o.id}`);
      RL.save(); flashAdmin = `<p class="notice">Payment for ${esc(o.id)} verified. The order is now Confirmed.</p>`; RL.render();
    },
    async 'pay-no'(el) {
      const o = S().orders.find((x) => x.id === el.dataset.id);
      if (!o || !o.manualPay) return;
      const r = document.querySelector(`[data-reason="${el.dataset.id}"]`);
      if (!await ask(`Mark the payment for ${o.id} as not received? The customer will be asked to call you.`)) return;
      Object.assign(o.manualPay, { status: 'rejected', by: role(), doneAt: new Date().toISOString(), reason: r ? r.value.trim() : '' });
      o.paymentStatus = 'Payment not found';
      RL.save(); flashAdmin = `<p class="notice">Payment for ${esc(o.id)} marked as not received.</p>`; RL.render();
    },
    'send-steadfast'(el) {
      const o = S().orders.find((x) => x.id === el.dataset.id);
      if (!o || o.courier) return;
      const n = Math.floor(100000 + Math.random() * 900000);
      o.courier = { name: 'Steadfast', consignmentId: 'SF' + n, tracking: 'RB' + n.toString(36).toUpperCase(), sentAt: new Date().toISOString(), cod: /Due on delivery/.test(o.paymentStatus) ? o.total : 0 };
      if (['Placed', 'Confirmed'].includes(o.status)) setOrderStatus(o.id, 'Packed');
      RL.save(); flashAdmin = `<p class="notice">${esc(o.id)} sent to Steadfast (demo). Consignment ${esc(o.courier.consignmentId)}, cash to collect ${money(o.courier.cod)}.</p>`; RL.render();
    },
    'quick-reply'(el) { const t = document.getElementById('reply-text'); if (t) { t.value = el.dataset.text; t.focus(); } },
    'approve-b2b'() {
      const a = S().account;
      a.pending = false;
      RL.save();
      flashAdmin = '<p class="notice">Business account approved. Business pricing now applies to this demo account.</p>';
      RL.render();
    },
    review(el) {
      const r = S().reviews.find((x) => x.id === el.dataset.id);
      if (!r) return;
      r.status = el.dataset.status;
      if (r.status === 'rejected' && RL.BE && RL.BE.dropReviewPhotos) RL.BE.dropReviewPhotos(RL.reviewShots(r)).catch(() => {}); // rejected photos are deleted
      RL.save();
      flashAdmin = `<p class="notice">Review ${esc(r.status)}.</p>`;
      RL.render();
    },
    'toggle-coupon'(el) {
      const c = S().coupons.find((x) => x.code === el.dataset.id);
      if (c) { c.active = !c.active; RL.save(); RL.render(); }
    },
    'return-next'(el) {
      const r = S().returns.find((x) => x.id === el.dataset.id);
      if (!r || !RETURN_NEXT[r.status]) return;
      r.status = RETURN_NEXT[r.status];
      RL.save();
      RL.render();
    },
    'open-chat'(el) { adminChat = el.dataset.id; RL.render(); },
    'draft-reply'(el) {
      const ta = el.closest('form').querySelector('textarea');
      if (ta) ta.value = draftReply(el.dataset.text || '');
    },
    'po-receive'(el) {
      const po = S().purchaseOrders.find((x) => x.id === el.dataset.id);
      if (!po || po.status !== 'Ordered') return;
      const v = findVariant(po.variantId);
      if (v) v.stock += po.qty;
      po.status = 'Received';
      RL.save();
      RL.render();
    },
    'toggle-email'(el) {
      const t = S().emailTemplates.find((x) => x.key === el.dataset.id);
      if (t) { t.enabled = !t.enabled; RL.save(); RL.render(); }
    },
    'test-webhook'(el) {
      const w = S().webhooks.find((x) => x.id === el.dataset.id);
      if (!w) return;
      S().webhookLog.unshift({ at: new Date().toISOString(), url: w.url, event: 'test', status: 'Simulated (not sent)', payload: '{"test":true}' });
      RL.save();
      RL.render();
    },
    'export-products'() {
      downloadCsv('relaxo-products.csv', [['name', 'category', 'price', 'stock']].concat(S().products.map((p) => [p.name, p.category, p.price, p.variants.reduce((a, v) => a + v.stock, 0)])));
    },
    'export-orders'() {
      downloadCsv('relaxo-orders.csv', [['order', 'date', 'customer', 'phone', 'total', 'payment', 'status']].concat(S().orders.map((o) => [o.id, o.createdAt, o.customer.name, o.customer.phone, o.total, o.payment, o.status])));
    },
    'export-sales'() {
      const by = {};
      S().orders.filter((o) => o.status !== 'Cancelled').forEach((o) => { by[o.createdAt] = (by[o.createdAt] || 0) + o.total; });
      downloadCsv('relaxo-sales-by-day.csv', [['date', 'revenue']].concat(Object.keys(by).sort().map((d) => [d, by[d]])));
    },
    'export-customers'() {
      const seen = {};
      S().orders.forEach((o) => { const k = o.customer.phone; if (!seen[k]) seen[k] = { name: o.customer.name, email: o.customer.email, orders: 0 }; seen[k].orders += 1; });
      downloadCsv('relaxo-customers.csv', [['name', 'phone', 'email', 'orders']].concat(Object.entries(seen).map(([ph, c]) => [c.name, ph, c.email, c.orders])));
    },
    backup() {
      downloadFile('relaxo-demo-backup.json', 'application/json', JSON.stringify(S(), null, 2));
    },
    async reset() {
      if (RL.BE) return; // never on the live store: it would replace the real products
      if (await ask('Reset all demo data to the sample set? This clears orders and changes in this browser.')) RL.reset();
    },
    'download-sitemap'() { downloadFile('sitemap.xml', 'application/xml', lastSitemap); },
  };

  const CHANGE = {
    async 'bulk-file'(el) {
      const file = el.files && el.files[0]; if (!file) return;
      try {
        let table;
        if (/\.xlsx?$/i.test(file.name)) {
          const X = await loadXlsx();
          const wb = X.read(await file.arrayBuffer(), { type: 'array' });
          table = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
        } else table = csvParse((await file.text()).replace(/^\ufeff/, ''));
        bulk.rows = bulkCheck(table); bulk.fileName = file.name;
        if (!bulk.rows.length) flashAdmin = '<p class="notice bad">No product rows found in that file.</p>';
      } catch (e) { flashAdmin = `<p class="notice bad">${esc(e.message || 'That file could not be read.')}</p>`; }
      el.value = ''; RL.render();
    },
    'bulk-photos'(el) { bulk.photos = bulk.photos.concat([...(el.files || [])]); el.value = ''; RL.render(); },
    'slide-image'(el) {
      const file = el.files && el.files[0];
      if (!file) return;
      const i = +el.dataset.i;
      const form = el.closest('form');
      if (form) readSlide(form, S().site.slides[i]);
      resizeImage(file, 1600).then((src) => RL.storeImage(src, 'posters')).then((src) => { S().site.slides[i].image = src; if (RL.save()) savedFlash('Poster photo'); RL.render(); })
        .catch(() => { flashAdmin = '<p class="notice bad">That file could not be read. Choose a JPG or PNG photo.</p>'; RL.render(); });
    },
    'cat-field'(el) {
      const c = S().categories.find((x) => x.slug === el.dataset.slug);
      if (!c) return;
      const v = el.value.trim();
      if (el.dataset.field === 'name' && !v) { el.value = c.name; return; }
      c[el.dataset.field] = v; RL.save(); RL.toast('Saved');
    },
    'paylogo'(el) {
      const file = el.files && el.files[0]; if (!file) return;
      resizeImage(file, 400).then((src) => RL.storeImage(src, 'logos')).then((src) => { S().site.payLogos = Object.assign({}, S().site.payLogos, { [el.dataset.k]: src }); RL.save(); savedFlash('Payment logo'); RL.render(); })
        .catch(() => { flashAdmin = '<p class="notice bad">That file could not be read. Choose a PNG or JPG.</p>'; RL.render(); });
    },
    'cat-image'(el) {
      const file = el.files && el.files[0];
      const c = S().categories.find((x) => x.slug === el.dataset.slug);
      if (!file || !c) return;
      resizeImage(file, 700).then((src) => RL.storeImage(src, 'categories')).then((src) => { c.image = src; RL.save(); RL.render(); })
        .catch(() => { flashAdmin = '<p class="notice bad">That file could not be read. Choose a JPG or PNG photo.</p>'; RL.render(); });
    },
    'product-photos'(el) {
      const files = [...(el.files || [])].slice(0, Math.max(0, 6 - draft.images.length));
      if (!files.length) { RL.toast('You can add up to 6 photos.'); return; }
      const box = document.getElementById('draft-photos'); if (box) box.insertAdjacentHTML('beforeend', '<p class="small muted" id="ph-wait">Preparing photos…</p>');
      Promise.all(files.map((f) => resizeImage(f, 900).then((src) => RL.storeImage(src, 'products')).catch((e) => { RL.toast(e && e.message ? e.message : 'A photo could not be added.'); return null; }))).then((list) => { list.filter(Boolean).forEach((src) => draft.images.push(src)); drawDraft(); el.value = ''; });
    },
    'chat-online'(el) { S().site.chatOnline = el.checked; RL.save(); RL.render(); },
    vmode(el) { el.form.querySelectorAll('.vbox').forEach((b) => { b.hidden = b.dataset.v !== el.value; }); },
    'order-status'(el) { setOrderStatus(el.dataset.id, el.value); RL.render(); },
    price(el) {
      const p = S().products.find((x) => x.id === el.dataset.id);
      if (!p) return;
      p.price = Math.max(1, parseInt(el.value, 10) || p.price);
      RL.save();
      RL.render();
    },
    stock(el) {
      const v = findVariant(el.dataset.id);
      if (!v) return;
      v.stock = Math.max(0, parseInt(el.value, 10) || 0);
      RL.save();
      RL.render();
    },
    'csv-file'(el) {
      const file = el.files && el.files[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = () => { const ta = el.closest('form').querySelector('textarea'); if (ta) ta.value = r.result; };
      r.readAsText(file);
    },
    'restore-file'(el) {
      const file = el.files && el.files[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        let s = null;
        try { s = JSON.parse(r.result); } catch (e) { s = null; }
        if (!s || s.version !== 1 || !Array.isArray(s.products)) {
          flashAdmin = '<p class="notice bad">That file is not a valid Relaxo demo backup.</p>';
          RL.render();
          return;
        }
        ask('Replace all demo data with this backup?').then((ok) => { if (ok) RL.replaceState(s); });
      };
      r.readAsText(file);
    },
  };

  function readSlide(f, sl) {
    const fd = new FormData(f);
    ['kicker', 'title', 'text', 'cta', 'link', 'bg', 'kind'].forEach((k) => { if (fd.has(k)) sl[k] = String(fd.get(k) || '').trim(); });
  }
  const num = (v, d) => { const n = parseFloat(v); return isFinite(n) && n >= 0 ? n : d; };
  function readReturns(f) {
    const fd = new FormData(f), r = ST().returns;
    r.on = fd.has('on'); r.days = Math.round(num(fd.get('days'), r.days)); r.refund = String(fd.get('refund') || r.refund); r.shipPaidBy = String(fd.get('shipPaidBy') || r.shipPaidBy);
    r.policy = String(fd.get('policy') || '').trim() || r.policy;
  }
  const AFORMS = {
    async 'cust-reset'(f) {
      const pw = String(new FormData(f).get('pw') || '');
      try { await BEa().resetCustomer(f.dataset.phone, pw); RL.toast('New password saved. Tell the customer on WhatsApp.'); f.reset(); } catch (e) { RL.toast(e.message); }
    },
    async 'alerts-save'(f) {
      const fd = new FormData(f);
      const patch = { wa_on: fd.has('wa_on'), wa_phone: String(fd.get('wa_phone') || '').trim(), email_on: fd.has('email_on'), customer_email_on: fd.has('customer_email_on'),
        admin_emails: String(fd.get('admin_emails') || '').trim(), from_email: String(fd.get('from_email') || '').trim(), from_name: String(fd.get('from_name') || '').trim(), site_url: String(fd.get('site_url') || '').trim().replace(/\/$/, '') };
      patch.tg_on = fd.has('tg_on'); patch.tg_chat = String(fd.get('tg_chat') || '').replace(/\s+/g, '');
      const tk = String(fd.get('tg_token') || '').trim(); if (tk) patch.tg_token = tk;
      if (patch.tg_on && (!patch.tg_chat || !(tk || alertCache.cfg.tg_token))) return RL.toast('Add the Telegram bot token and your chat ID first.');
      const wk = String(fd.get('wa_key') || '').trim(); if (wk) patch.wa_key = wk;
      const bk = String(fd.get('brevo_key') || '').trim(); if (bk) patch.brevo_key = bk;
      if (patch.wa_on && (!patch.wa_phone || !(wk || alertCache.cfg.wa_key))) return RL.toast('Add the WhatsApp number and the CallMeBot key first.');
      if ((patch.email_on || patch.customer_email_on) && (!patch.from_email || !(bk || alertCache.cfg.brevo_key))) return RL.toast('Add the Brevo key and the "send from" email first.');
      try { await BEa().saveAlertSettings(patch); alertCache = null; savedFlash('Alert settings'); RL.render(); } catch (e) { RL.toast(e.message); }
    },
    'set-business'(f) { const v = String(new FormData(f).get('businessName') || '').trim(); if (!v) return; ST().businessName = v; RL.save(); savedFlash('Business name'); RL.render(); },
    'set-delivery'(f) {
      const fd = new FormData(f);
      ST().zones = ST().zones.map((z, i) => ({ zone: String(fd.get('zone-' + i) || z.zone).trim() || z.zone, fee: Math.round(num(fd.get('fee-' + i), z.fee)), eta: String(fd.get('eta-' + i) || '').trim() }));
      ST().freeOver = Math.round(num(fd.get('freeOver'), 0)); ST().codFee = Math.round(num(fd.get('codFee'), 0)); ST().pickup = fd.has('pickup');
      const wasFree = !!ST().freeAll; ST().freeAll = fd.has('freeAll');
      const site = RL.state ? RL.state.site : null;
      RL.save(); savedFlash('Delivery charges'); RL.render();
    },
    'set-pay'(f) {
      const fd = new FormData(f), P = ST().pay, bad = [];
      P.cod.on = fd.has('cod');
      ['bkash', 'nagad', 'rocket'].forEach((k) => {
        const n = String(fd.get(k + '-number') || '').replace(/[\s-]/g, '');
        const ok = !n || (k === 'rocket' ? /^01[3-9]\d{9}$/.test(n) : /^01[3-9]\d{8}$/.test(n));
        if (!ok) bad.push(k === 'rocket' ? 'Rocket numbers have 12 digits (your mobile number plus one digit).' : `The ${k === 'bkash' ? 'bKash' : 'Nagad'} number must be 11 digits, starting 01.`);
        else P[k].number = n;
        P[k].on = fd.has(k + '-on'); P[k].type = String(fd.get(k + '-type') || 'Personal');
      });
      if (!P.cod.on && !['bkash', 'nagad', 'rocket'].some((k) => P[k].on && P[k].number)) bad.push('Turn on at least one payment method, or customers cannot check out.');
      RL.save();
      flashAdmin = bad.length ? `<div class="notice bad">${bad.map((b) => `<p>${esc(b)}</p>`).join('')}</div>` : '<p class="notice">Payments saved.</p>';
      RL.render();
    },
    'set-returns'(f) { readReturns(f); RL.save(); savedFlash('Returns'); RL.render(); },
    'set-wholesale'(f) { const fd = new FormData(f), w = ST().wholesale; w.on = fd.has('on'); w.minQty = Math.max(1, Math.round(num(fd.get('minQty'), w.minQty))); w.pct = Math.min(90, Math.max(1, num(fd.get('pct'), w.pct))); RL.save(); savedFlash('Wholesale'); RL.render(); },
    'set-loyalty'(f) { const fd = new FormData(f), l = ST().loyalty; l.on = fd.has('on'); l.earnPer100 = Math.round(num(fd.get('earnPer100'), l.earnPer100)); l.pointValue = num(fd.get('pointValue'), l.pointValue) || l.pointValue; l.minRedeem = Math.round(num(fd.get('minRedeem'), l.minRedeem)); RL.save(); savedFlash('Loyalty points'); RL.render(); },
    'set-gift'(f) { const fd = new FormData(f), g = ST().gift; g.on = fd.has('on'); const a = String(fd.get('amounts') || '').split(/[,\s]+/).map((x) => parseInt(x, 10)).filter((x) => x > 0); if (a.length) g.amounts = [...new Set(a)].sort((x, y) => x - y); RL.save(); savedFlash('Gift cards'); RL.render(); },
    'set-steadfast'(f) {
      const fd = new FormData(f), sf = ST().steadfast;
      const key = String(fd.get('apiKey') || '').trim(), sec = String(fd.get('secretKey') || '').trim();
      sf.on = fd.has('on');
      if (key || sec) {
        if (!key || !sec) { flashAdmin = '<p class="notice bad">Enter both the API key and the secret key.</p>'; return RL.render(); }
        sf.connected = true; sf.keyHint = key.slice(-4); sf.testedAt = new Date().toLocaleString();
      }
      f.reset();
      RL.save(); flashAdmin = `<p class="notice">${sf.connected ? 'Steadfast settings saved. Connection test passed (demo).' : 'Saved. Add your keys to connect.'}</p>`; RL.render();
    },
    'site-offer'(f) { const fd = new FormData(f); S().site.offer = String(fd.get('offer') || '').trim(); S().site.note = String(fd.get('note') || '').trim(); RL.save(); savedFlash('Offer bar'); RL.render(); },
    'slide-save'(f) { readSlide(f, S().site.slides[+f.dataset.i]); RL.save(); savedFlash('Poster'); RL.render(); },
    'site-show'(f) { const fd = new FormData(f); Object.keys(S().site.show).forEach((k) => { S().site.show[k] = fd.has(k); }); RL.save(); savedFlash('Homepage sections'); RL.render(); },
    'site-contact'(f) { const fd = new FormData(f); ['phone', 'email', 'address', 'facebook', 'whatsapp', 'about'].forEach((k) => { S().site[k] = String(fd.get(k) || '').trim(); }); RL.save(); savedFlash('Contact details'); RL.render(); },
    'site-chat'(f) { const fd = new FormData(f); S().site.chatOnline = fd.has('online'); S().site.chatGreeting = String(fd.get('greeting') || '').trim() || 'Hi! How can we help?'; RL.save(); savedFlash('Chat settings'); RL.render(); },
    'cat-add'(f) {
      const fd = new FormData(f);
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      let slug = slugify(name); let k = 2;
      while (S().categories.some((c) => c.slug === slug)) slug = slugify(name) + '-' + k++;
      S().categories.push({ slug, name, nameBn: String(fd.get('nameBn') || '').trim(), image: '' });
      RL.save(); flashAdmin = `<p class="notice">Category "${esc(name)}" added. Add a photo below if you like.</p>`; RL.render();
    },
    'product-save'(f) {
      const fd = new FormData(f);
      const errs = [];
      const name = String(fd.get('name') || '').trim();
      const price = parseInt(fd.get('price'), 10);
      const cmpRaw = parseInt(fd.get('compareAt'), 10);
      if (!name) errs.push('Type a product name.');
      const many = fd.get('vmode') === 'many';
      if (!many && !(price > 0)) errs.push('Type a selling price above 0.');
      const old = f.dataset.id ? S().products.find((x) => x.id === f.dataset.id) : null;
      const id = old ? old.id : nextProductId();
      const keepId = (label) => { const v = old && old.variants.find((x) => x.label === label); return v ? v.id : `${id}-${slugify(label)}`; };
      const st = parseInt(fd.get('stock'), 10);
      if (!many && !(st >= 0)) errs.push('Type how many you have in stock (0 or more).');
      const variants = many ? readRows(f, id, old, errs) : [{ id: (old && old.variants[0] && old.variants.length === 1) ? old.variants[0].id : keepId('Standard'), label: 'Standard', hex: '#D9C8A9', stock: Math.max(0, st || 0) }];
      const box = document.getElementById('pform-errors');
      if (errs.length) { if (box) { box.hidden = false; box.innerHTML = errs.map((e) => `<p>${esc(e)}</p>`).join(''); box.focus(); } return; }
      const low = many ? variants.reduce((a, v) => (v.price < a.price ? v : a)) : null; // the product shows its lowest price
      const data = {
        name, category: String(fd.get('category')), price: low ? low.price : price, compareAt: low ? low.compareAt : cmpRaw > price ? cmpRaw : null,
        description: String(fd.get('description') || '').trim(),
        materials: String(fd.get('materials') || '').trim().slice(0, 2000), details: String(fd.get('details') || '').trim().slice(0, 3000), hidden: fd.has('hidden'),
        bestSeller: fd.has('bestSeller'), variants, images: draft.images.slice(),
      };
      if (old) Object.assign(old, data);
      else {
        let slug = slugify(name); let k = 2;
        while (S().products.some((p) => p.slug === slug)) slug = slugify(name) + '-' + k++;
        S().products.push(Object.assign({ id, slug, rating: 0, reviewCount: 0, tags: [String(fd.get('category'))] }, data));
      }
      if (!RL.save()) return;
      draft = { key: null, images: [] };
      flashAdmin = `<p class="notice">"${esc(name)}" saved. <a href="#/product/${esc(old ? old.slug : S().products[S().products.length - 1].slug)}" target="_blank" rel="noopener">See it on the store</a></p>`;
      go('#/admin/products');
    },
    async 'admin-login'(f) {
      const be = BEa();
      if (!be) {
        sessionStorage.setItem(ROLE_KEY, String(new FormData(f).get('role') || 'Support'));
        location.hash = '#/admin';
        return RL.render();
      }
      const fd = new FormData(f);
      const email = String(fd.get('email') || '').trim().toLowerCase();
      const pw = String(fd.get('password') || '');
      loginEmail = email; bagSit();
      const btn = f.querySelector('button[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'Please wait…'; }
      try {
        if (f.dataset.mode === 'reset') {
          await be.resetPassword(email);
          loginMode = 'in'; flashAdmin = '<p class="notice">Check your email for a link to choose a new password.</p>'; return RL.render();
        }
        if (f.dataset.mode === 'up') {
          if (pw.length < 8) throw new Error('Use at least 8 characters for your password.');
          const signedIn = await be.signUp(email, pw);
          if (!signedIn) { loginMode = 'in'; flashAdmin = '<p class="notice">Account created. Open the confirmation email we sent to ' + esc(email) + ', then sign in here.</p>'; return RL.render(); }
        } else {
          await be.signIn(email, pw);
        }
        const r = await be.loadStaff(S());
        if (!r) { await be.signOut(); throw new Error('This email is not on the staff list. Ask the owner to add it.'); }
        sessionStorage.setItem(ROLE_KEY, r);
        flashAdmin = `<p class="notice">Welcome. You are signed in as ${esc(r)}.</p>`;
        go('#/admin/dashboard');
      } catch (e) {
        flashAdmin = `<p class="notice bad">${esc(e.message)}</p>`;
        RL.render();
      }
    },
    async 'set-password'(f) {
      const pw = String(new FormData(f).get('password') || '');
      if (pw.length < 8) { flashAdmin = '<p class="notice bad">Use at least 8 characters.</p>'; return RL.render(); }
      try { await BEa().updatePassword(pw); flashAdmin = '<p class="notice">Password changed.</p>'; return go('#/admin/dashboard'); } catch (e) { flashAdmin = `<p class="notice bad">${esc(e.message)}</p>`; }
      RL.render();
    },
    'add-product'(f) {
      const fd = new FormData(f);
      const name = String(fd.get('name') || '').trim();
      const price = parseInt(fd.get('price'), 10);
      const stock = parseInt(fd.get('stock'), 10);
      if (!name || !(price > 0) || !(stock >= 0)) { flashAdmin = '<p class="notice bad">Enter a name, a price above 0 and a stock figure.</p>'; return RL.render(); }
      const id = nextProductId();
      S().products.push({
        id, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + id.toLowerCase(), name,
        category: String(fd.get('category')), price, compareAt: null, rating: 0, reviewCount: 0, tags: [String(fd.get('category'))],
        description: 'Sample copy. Replace with approved product copy.', variants: [{ id: id + '-std', label: 'Standard', hex: '#D9C8A9', stock }], bestSeller: false,
      });
      RL.save();
      flashAdmin = `<p class="notice">Added ${esc(name)}.</p>`;
      RL.render();
    },
    'import-csv'(f) {
      lastCsvMsg = importCsv(String(new FormData(f).get('csv') || ''));
      RL.render();
    },
    'add-coupon'(f) {
      const fd = new FormData(f);
      const code = String(fd.get('code') || '').trim().toUpperCase();
      if (!code) return;
      if (S().coupons.some((c) => c.code === code)) { flashAdmin = '<p class="notice bad">That code already exists.</p>'; return RL.render(); }
      S().coupons.push({ code, type: String(fd.get('type')), value: Number(fd.get('value')) || 0, min: Number(fd.get('min')) || 0, active: true });
      RL.save();
      RL.render();
    },
    'chat-reply'(f) {
      const fd = new FormData(f);
      const text = String(fd.get('text') || '').trim();
      if (!text) return;
      S().chat.push({ sessionId: String(fd.get('session')), from: 'agent', text, at: new Date().toISOString() });
      RL.save();
      RL.render();
      const t = document.getElementById('reply-text'); if (t) t.focus();
    },
    'add-supplier'(f) {
      const fd = new FormData(f);
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      S().suppliers.push({ id: 'S' + (S().suppliers.length + 1), name, contact: String(fd.get('contact') || '').trim() });
      RL.save();
      RL.render();
    },
    'create-po'(f) {
      const fd = new FormData(f);
      const sup = S().suppliers.find((s) => s.id === String(fd.get('supplier')));
      const v = findVariant(String(fd.get('variant')));
      const qty = parseInt(fd.get('qty'), 10);
      if (!sup || !v || !(qty > 0)) return;
      const p = S().products.find((x) => x.variants.includes(v));
      S().purchaseOrders.unshift({ id: 'PO-' + (S().purchaseOrders.length + 1001), supplier: sup.name, variantId: v.id, item: (p ? p.name : '') + ' · ' + v.label, qty, unitCost: Number(fd.get('cost')) || 0, status: 'Ordered', at: today() });
      RL.save();
      RL.render();
    },
    'pos-sale'(f) {
      const fd = new FormData(f);
      const v = findVariant(String(fd.get('variant')));
      const qty = parseInt(fd.get('qty'), 10);
      if (!v || !(qty > 0)) return;
      if (v.stock < qty) { flashAdmin = `<p class="notice bad">Only ${v.stock} in stock for that option.</p>`; return RL.render(); }
      const p = S().products.find((x) => x.variants.includes(v));
      const unit = RL.vPrice(p, v);
      v.stock -= qty;
      const id = 'SC' + Date.now().toString(36).toUpperCase(); // shop counter numbers never meet the online numbers (RB…)
      S().orders.unshift({
        id, createdAt: today(), channel: 'POS', customer: { name: 'Walk-in customer', phone: '', email: '', zone: '', address: '' },
        delivery: 'In store', pickupPoint: null, items: [{ productId: p.id, variantId: v.id, name: p.name, label: v.label, size: v.size || '', color: v.color || '', qty, unit }],
        subtotal: unit * qty, discount: 0, shipping: 0, codFee: 0, giftUsed: 0, loyaltyUsed: 0, total: unit * qty,
        payment: 'Cash (POS)', paymentStatus: 'Paid', status: 'Delivered', timeline: [{ status: 'Placed', at: today() }, { status: 'Delivered', at: today() }], poNumber: null,
      });
      RL.save();
      lastReceipt = `Receipt ${id}\n${p.name} · ${v.label}\n${qty} x ${money(unit)} = ${money(unit * qty)}\nPaid: cash (POS demo)`;
      RL.render();
    },
    'issue-gift'(f) {
      const amount = parseInt(new FormData(f).get('amount'), 10);
      if (!(amount >= 100)) return;
      const rnd = (n) => Math.random().toString(36).slice(2, 2 + n).toUpperCase().padEnd(n, 'X');
      S().giftCards.unshift({ code: 'GC-' + rnd(4) + '-' + rnd(4), balance: amount, initial: amount, createdAt: today() });
      RL.save();
      RL.render();
    },
    'add-webhook'(f) {
      const url = String(new FormData(f).get('url') || '').trim();
      const event = String(new FormData(f).get('event') || '*');
      if (!/^https:\/\//.test(url)) { flashAdmin = '<p class="notice bad">Use an https:// address.</p>'; return RL.render(); }
      S().webhooks.push({ id: 'W' + (S().webhooks.length + 1), url, event, active: true });
      RL.save();
      RL.render();
    },
    'ai-desc'(f) {
      const fd = new FormData(f);
      const p = RL.productById(String(fd.get('pid')));
      const tone = String(fd.get('tone'));
      if (!p) return;
      const lead = { warm: 'Sink in and unwind.', simple: 'A simple, comfortable seat.', premium: 'Made for a calm, considered room.' }[tone] || '';
      lastAi = `${lead} The ${p.name} is sample copy for the Relaxo range.\n[Demo template text, not an AI model. Replace with approved copy.]`;
      RL.render();
    },
    'ai-faq'(f) {
      const topic = String(new FormData(f).get('topic'));
      const faq = {
        delivery: 'Q: How long does delivery take?\nA: [Sample] About 1 day in Dhaka and 2–3 days outside Dhaka. Owner to confirm.',
        returns: 'Q: Can I return an item?\nA: [Sample] Requests are made on the Returns page. Owner policy to confirm the window and conditions.',
        payment: 'Q: Which payment methods are accepted?\nA: [Sample] Cash on delivery, bKash and Nagad once live. Owner to confirm.',
        pickup: 'Q: Can I collect my order?\nA: [Sample] Choose store pickup at checkout. Pickup points are placeholders.',
      }[topic];
      lastAi = faq || '';
      RL.render();
    },
    'ai-summary'() {
      const o = S().orders.filter((x) => x.status !== 'Cancelled');
      const rev = o.reduce((a, x) => a + x.total, 0);
      const top = {};
      S().orders.forEach((x) => x.items.forEach((i) => { top[i.name] = (top[i.name] || 0) + i.qty; }));
      const best = Object.entries(top).sort((a, b) => b[1] - a[1])[0];
      const q = S().chat.filter((m) => m.from === 'customer').slice(-5).map((m) => m.text).join(' | ');
      lastAi = `Orders (excluding cancelled): ${o.length}. Revenue: ${money(rev)}. Top product: ${best ? best[0] + ' (' + best[1] + ' units)' : 'none yet'}.\nRecent customer questions: ${q || 'none yet'}.\n[Demo summary computed from the sample data. An AI model would write this in prose.]`;
      RL.render();
    },
    async 'add-staff'(f) {
      const fd = new FormData(f);
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      if (BEa()) {
        const email = String(fd.get('email') || '').trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { flashAdmin = '<p class="notice bad">Enter a valid email.</p>'; return RL.render(); }
        try {
          await BEa().addStaff(email, name, String(fd.get('role')));
          S().staff = S().staff.filter((x) => x.email !== email).concat([{ id: email, email, name, role: String(fd.get('role')) }]);
          flashAdmin = `<p class="notice">${esc(name)} added. They open the admin, choose "First time? Create your password" and use ${esc(email)}.</p>`;
        } catch (e) { flashAdmin = `<p class="notice bad">${esc(e.message)}</p>`; }
        return RL.render();
      }
      S().staff.push({ id: 'U' + (S().staff.length + 1), name, role: String(fd.get('role')) });
      RL.save();
      RL.render();
    },
    sitemap(f) {
      const base = String(new FormData(f).get('base') || '').trim();
      if (!/^https:\/\//.test(base)) { flashAdmin = '<p class="notice bad">Use an https:// address.</p>'; return RL.render(); }
      lastSitemap = sitemapXml(base);
      RL.render();
    },
  };

  if (EXT) {
    EXT.init({
      S, ST, esc, money, ask, go, BEa, role, can, kpi, resizeImage, setOrderStatus,
      setFlash(h) { flashAdmin = h; }, savedFlash,
    });
    Object.assign(VIEWS, EXT.views); Object.assign(ACT, EXT.act); Object.assign(CHANGE, EXT.change); Object.assign(AFORMS, EXT.forms);
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-a]');
    if (!el) return;
    const fn = ACT[el.dataset.a];
    if (fn) { e.preventDefault(); fn(el); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest && e.target.closest('[data-a-change]');
    if (!el) return;
    const fn = CHANGE[el.dataset.aChange];
    if (fn) fn(el);
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest && e.target.closest('form[data-aform]');
    if (!f) return;
    e.preventDefault();
    const fn = AFORMS[f.dataset.aform];
    if (fn) fn(f);
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el || !el.dataset || el.dataset.aInput !== 'filter-products') return;
    const q = (document.getElementById('pf-q') || {}).value || '';
    const c = (document.getElementById('pf-c') || {}).value || '';
    document.querySelectorAll('.plist li').forEach((li) => { li.hidden = !(li.dataset.name.includes(q.toLowerCase().trim()) && (!c || li.dataset.cat === c)); });
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el && el.id === 'pf-c') el.dispatchEvent(new Event('input', { bubbles: true }));
  });

  function render(hash) {
    if (!role()) return loginView();
    if (knownOrders === null && S().orders) knownOrders = new Set(S().orders.map((o) => o.id));
    const parts = (hash || '').split('/');
    const tab = parts[2] || 'dashboard';
    const args = parts.slice(3).map(decodeURIComponent);
    const unread = totalUnread();
    lastUnread = unread;
    const pend = pendingPays().length;
    const fresh = S().orders.filter((o) => o.status === 'Placed').length;
    const label = (k, l) => (k === 'support' && unread ? `${l} <b class="ubadge">${unread}</b>` : k === 'payments' && pend ? `${l} <b class="ubadge">${pend}</b>` : k === 'orders' && fresh ? `${l} <b class="ubadge">${fresh}</b>` : l);
    const nav = GROUPS.map(([g, items]) => {
      const mine = items.filter(([k]) => can(k));
      if (!mine.length) return '';
      const links = mine.map(([k, l]) => `<a href="#/admin/${k}" ${k === tab ? 'aria-current="page"' : ''}>${label(k, l)}</a>`).join('');
      if (g === 'Advanced') return `<details class="more-nav" ${mine.some(([k]) => k === tab) ? 'open' : ''}><summary>More tools</summary>${links}</details>`;
      return `<h3><span class="gi">${GICON[g] || ''}</span>${g}</h3>${links}`;
    }).join('');
    const known = VIEWS[tab];
    const body = !known ? '<p class="notice bad">That admin page does not exist.</p>'
      : can(tab) ? known(args)
      : '<p class="notice bad">Your staff role cannot open this tab.</p>';
    const note = flashAdmin;
    flashAdmin = '';
    menuOpen = false;
    const quick = [['dashboard', 'Home', '⌂'], ['orders', 'Orders', '▤'], ['payments', 'Payments', '৳'], ['products', 'Products', '▦'], ['support', 'Chat', '✉']].filter(([k]) => can(k));
    return `<div class="admin">
      <header class="admin-top">
        <button class="amenu-btn" data-a="admin-menu" aria-label="Admin menu">☰</button>
        <strong>Relaxo admin</strong>
        <a class="view-store" href="/">View store</a>
      </header>
      <aside class="admin-side">
        <div class="admin-who"><span class="avatar" aria-hidden="true">${esc((BEa() && BEa().email ? BEa().email : role())[0].toUpperCase())}</span><div><strong>${esc(role())}</strong><span title="${esc(BEa() && BEa().email ? BEa().email : '')}">${esc(BEa() && BEa().email ? BEa().email : 'Demo mode')}</span></div></div>
        <p class="admin-links">${BEa() ? '<a href="#/admin/password">Change password</a>' : ''}<button class="link" data-a="admin-logout">Sign out</button></p>
        <nav aria-label="Admin">${nav}</nav>
      </aside>
      <div class="admin-scrim" data-a="admin-menu"></div>
      <section class="admin-main">${note}${body}</section>
      <nav class="admin-bottom" aria-label="Admin shortcuts">${quick.map(([k, l, i]) => `<a href="#/admin/${k}" ${k === tab ? 'aria-current="page"' : ''}><span aria-hidden="true">${i}</span>${l}${k === 'support' && unread ? `<b class="ubadge">${unread}</b>` : k === 'orders' && fresh ? `<b class="ubadge">${fresh}</b>` : k === 'payments' && pend ? `<b class="ubadge">${pend}</b>` : ''}</a>`).join('')}</nav>
    </div>`;
  }

  function after() {
    if (EXT) EXT.after();
    drawDraft();
    const log = document.getElementById('convo-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  let audioCtx = null;
  function ding() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach((t, i) => { const o = audioCtx.createOscillator(); const g = audioCtx.createGain(); o.frequency.value = i ? 1046 : 784; g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.3, audioCtx.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.35); o.connect(g).connect(audioCtx.destination); o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.4); });
    } catch (e) { /* no sound */ }
  }
  let knownOrders = null;
  function checkNewOrders() {
    const ids = S().orders.map((o) => o.id);
    if (knownOrders === null) { knownOrders = new Set(ids); return; }
    const fresh = S().orders.filter((o) => !knownOrders.has(o.id));
    ids.forEach((id) => knownOrders.add(id));
    if (!fresh.length) return;
    ding();
    const o = fresh[0];
    const text = `${o.id} · ${o.customer.name} · ${money(o.total)}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}`;
    RL.toast('New order: ' + text);
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('New order at ' + (ST().businessName || 'Relaxo'), { body: text, icon: 'icons/icon-192.png', tag: 'order-' + o.id }); } catch (e) { /* ignore */ }
  }

  /* Called when another tab (a customer) changes the data. */
  function onLiveUpdate() {
    checkNewOrders();
    const h = location.hash || '';
    const before = lastUnread;
    const now = totalUnread();
    if (now > before) RL.toast('New chat message');
    const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.id !== 'reply-text';
    if (!typing && (h.indexOf('#/admin/support') === 0 || h === '#/admin' || h.indexOf('#/admin/dashboard') === 0 || h.indexOf('#/admin/orders') === 0 || h.indexOf('#/admin/payments') === 0 || h.indexOf('#/admin/inbox') === 0 || h.indexOf('#/admin/returns') === 0)) {
      const t = document.getElementById('reply-text');
      const typed = t ? t.value : '';
      const focused = t && document.activeElement === t;
      RL.render();
      const t2 = document.getElementById('reply-text');
      if (t2) { t2.value = typed; if (focused) t2.focus(); }
    } else {
      lastUnread = now;
      document.querySelectorAll('.admin a[href="#/admin/support"]').forEach((a) => {
        const b = a.querySelector('.ubadge');
        if (now) { if (b) b.textContent = now; else a.insertAdjacentHTML('beforeend', ` <b class="ubadge">${now}</b>`); } else if (b) b.remove();
      });
    }
  }

  /* someone else saved shop changes: redraw list pages, never a form being filled in */
  function onShopUpdate() {
    const h = location.hash || '';
    const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    const formPage = /#\/admin\/(products\/|bulk|editor|settings|landings\/|features|fbads)/.test(h) && !/#\/admin\/products\/?$/.test(h);
    if (!typing && !formPage) RL.render();
  }
  window.RELAXO_ADMIN = { render, after, onLiveUpdate, onShopUpdate };
})();
