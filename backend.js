/* Relaxo store: connection to the Supabase database.
   Loaded before app.js. When it is active, the shop reads products and settings
   from the database, orders go to the server (which re-checks prices and stock),
   live chat works across devices, and staff sign in with email and password.
   When it is not active (opened as a local file, or ?demo), the store runs as
   the browser-only demo. */
(function () {
  const cfg = window.RELAXO_SUPABASE;
  // The browser-only demo runs only from a local file or on this computer (localhost), never on the real site.
  const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  let demoFlag = false;
  try { demoFlag = local && (/[?&]demo\b/.test(location.search) || localStorage.getItem('relaxo-demo') === '1'); } catch (e) { /* ignore */ }
  const active = !!(cfg && location.protocol !== 'file:' && !demoFlag);
  if (!active) { window.RELAXO_BE = { active: false, offline: !local }; return; }

  /* The database library (110 KB) is only needed for orders, chat and sign-in, so the store loads it when it is
     first used. Until then `sb` remembers the call and runs it once the library is here. The admin loads it at once. */
  let real = null; let coming = null;
  /* Every database request goes through our own address (/db, see functions/db), because some internet
     providers cannot reach supabase.co. If that door is not there or is over its daily limit, the request
     never reached the database, so it is safe to try the direct address instead. */
  const viaDoor = async (input, init) => {
    const u = String(input);
    if (local || typeof input === 'object' && input.url || u.indexOf(cfg.url) !== 0) return fetch(input, init);
    const r = await fetch(location.origin + '/db' + u.slice(cfg.url.length), init);
    return r.status === 405 || /text\/html/.test(r.headers.get('content-type') || '') ? fetch(input, init) : r;
  };
  const start = () => { if (!real) { real = window.supabase.createClient(cfg.url, cfg.publishableKey, { auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: viaDoor } }); real.auth.onAuthStateChange(onAuth); } return real; };
  const need = () => {
    if (real || window.supabase) return Promise.resolve(start());
    if (!coming) coming = new Promise((ok, no) => { const t = document.createElement('script'); t.src = '/vendor/supabase-2.45.4.js'; t.onload = () => ok(start()); t.onerror = () => { coming = null; t.remove(); no(new Error('Could not connect. Please check your internet and try again.')); }; document.head.appendChild(t); });
    return coming;
  };
  const later = (steps) => new Proxy(function () {}, {
    get: (_, k) => {
      if (k === 'then') { const run = need().then((c) => { let on = null, cur = c; for (const s of steps) { if (s.args) cur = cur.apply(on, s.args); else { on = cur; cur = cur[s.key]; } } return cur; }); return run.then.bind(run); }
      return typeof k === 'symbol' ? undefined : later([...steps, { key: k }]);
    },
    apply: (_, __, args) => later([...steps, { args }]),
  });
  const sb = new Proxy({}, { get: (_, k) => { if (!real) return typeof k === 'symbol' || k === 'then' ? undefined : later([{ key: k }]); const v = real[k]; return typeof v === 'function' ? v.bind(real) : v; } });
  const hdr = { apikey: cfg.publishableKey, Authorization: 'Bearer ' + cfg.publishableKey };
  const signedIn = () => { try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token/.test(k)); } catch (e) { return true; } };
  if (window.supabase) setTimeout(start, 0);
  else {
    if (/access_token=|type=recovery|error_description=/.test(location.hash) || /[?&](admin=1|code=)/.test(location.search)) setTimeout(need, 0);
    ['pointerdown', 'keydown'].forEach((n) => window.addEventListener(n, () => need().catch(() => {}), { once: true, passive: true })); // ready before it is needed
  }

  /* What lives where. */
  const PUBLIC_KEYS = ['products', 'categories', 'site', 'settings', 'coupons', 'pickupPoints', 'landings'];
  const PRIVATE_KEYS = ['giftCards', 'suppliers', 'purchaseOrders', 'emailTemplates', 'emailLog', 'webhooks', 'webhookLog'];

  const BE = {
    active: true, sb, role: null, email: '', hasPublic: false,
    lastPublic: '', lastPrivate: '', orderHash: {}, subHash: {}, stockBase: {}, giftBase: {},
  };
  const json = (v) => JSON.stringify(v);
  const errText = (e) => (e && (e.message || e.error_description || e.msg)) || 'Something went wrong. Please try again.';

  function stockMap(products) {
    const m = {};
    (products || []).forEach((p) => (p.variants || []).forEach((v) => { m[v.id] = v.stock; }));
    return m;
  }
  function giftMap(cards) { const m = {}; (cards || []).forEach((g) => { m[g.code] = g.balance; }); return m; }
  function publicDoc(state) {
    const d = {};
    PUBLIC_KEYS.forEach((k) => { d[k] = state[k]; });
    d.reviews = (state.reviews || []).filter((r) => r.status === 'approved');
    return d;
  }
  function privateDoc(state) { const d = {}; PRIVATE_KEYS.forEach((k) => { d[k] = state[k]; }); return d; }

  /* ---------- three-way merge ----------
     base = what this page last loaded or saved, mine = this page now, theirs = the database now.
     Only what this page changed is written; everything else keeps the newest database value,
     so two people (or two tabs) editing at once never wipe each other's work. */
  const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
  const same = (a, b) => canon(a) === canon(b);
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const keyOf = (x) => (isObj(x) ? (x.id != null ? 'id:' + x.id : x.slug != null ? 'slug:' + x.slug : x.code != null ? 'code:' + x.code : null) : null);
  const keyed = (arr) => Array.isArray(arr) && arr.length > 0 && arr.every((x) => keyOf(x) !== null);
  function merge3(base, mine, theirs) {
    if (same(mine, base)) return theirs === undefined ? mine : theirs;
    if (theirs === undefined || same(theirs, base) || same(mine, theirs)) return mine;
    if (Array.isArray(mine) && Array.isArray(theirs) && (keyed(mine) || keyed(theirs) || keyed(base))) {
      const B = new Map((Array.isArray(base) ? base : []).map((x) => [keyOf(x), x]));
      const T = new Map(theirs.map((x) => [keyOf(x), x]));
      const M = new Set(mine.map(keyOf));
      const out = [];
      mine.forEach((x) => {
        const k = keyOf(x);
        if (k === null) { out.push(x); return; }
        if (!T.has(k) && B.has(k)) { if (!same(x, B.get(k))) out.push(x); return; } // deleted elsewhere unless changed here
        out.push(merge3(B.get(k), x, T.get(k)));
      });
      theirs.forEach((x) => { const k = keyOf(x); if (k !== null && !M.has(k) && !B.has(k)) out.push(x); }); // added elsewhere
      return out;
    }
    if (isObj(mine) && isObj(theirs)) {
      const b = isObj(base) ? base : {};
      const out = {};
      new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach((k) => {
        if (!(k in mine) && (k in b)) return; // removed here
        const v = merge3(b[k], mine[k], theirs[k]);
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    return mine;
  }
  function applyPublic(state, d) {
    PUBLIC_KEYS.forEach((k) => { if (d[k] !== undefined) state[k] = d[k]; });
    const pending = (state.reviews || []).filter((r) => r.status !== 'approved' && r.subId);
    state.reviews = (d.reviews || []).concat(pending);
  }

  /* ---------- reading ---------- */
  BE.usePublic = function (state, d) {
    PUBLIC_KEYS.forEach((k) => { if (d[k] !== undefined) state[k] = d[k]; });
    const pending = (state.reviews || []).filter((r) => r.status !== 'approved' && r.subId);
    state.reviews = (d.reviews || []).concat(pending);
    BE.hasPublic = true;
    state.fromServer = true;
    BE.lastPublic = json(publicDoc(state));
    BE.stockBase = stockMap(state.products);
  };
  BE.loadPublic = async function (state) {
    let data = null; let error = null;
    // index.html starts this request before the scripts download, so the shop data is usually here already
    const early = window.RELAXO_PUB; window.RELAXO_PUB = null;
    if (early) { try { const rows = await early; data = Array.isArray(rows) && rows[0] ? rows[0] : null; if (!data) throw new Error('empty'); } catch (e) { data = null; } }
    if (!data) {
      const r = await viaDoor(cfg.url + '/rest/v1/store_docs?select=data&key=eq.public', { headers: hdr });
      if (!r.ok) error = new Error('Shop data: ' + r.status); else { const rows = await r.json(); data = rows[0] || null; }
    }
    if (error) throw error;
    if (!data || !data.data || !data.data.products) return false;
    const d = data.data;
    BE.usePublic(state, d);
    return true;
  };

  BE.restoreSession = async function (state) {
    if (!real && !window.supabase && !signedIn()) return null; // a normal visitor: nothing to restore
    const { data } = await sb.auth.getSession();
    if (!data || !data.session) return null;
    return BE.loadStaff(state);
  };

  BE.loadStaff = async function (state) {
    const { data: role, error } = await sb.rpc('staff_role');
    if (error || !role) { BE.role = null; return null; }
    BE.role = role;
    const { data: u } = await sb.auth.getUser();
    BE.email = (u && u.user && u.user.email) || '';
    // the shop's data, seeded from this browser the first time
    if (!BE.hasPublic) {
      const ok = await BE.loadPublic(state);
      if (!ok) await BE.pushPublic(state, true);
    }
    const { data: priv } = await sb.from('store_docs').select('data').eq('key', 'private').maybeSingle();
    if (priv && priv.data) PRIVATE_KEYS.forEach((k) => { if (priv.data[k] !== undefined) state[k] = priv.data[k]; });
    else await BE.pushPrivate(state, true);
    BE.lastPrivate = json(privateDoc(state));
    BE.giftBase = giftMap(state.giftCards);
    const { data: staff } = await sb.from('staff').select('email,name,role').order('created_at');
    if (staff) state.staff = staff.map((s) => ({ id: s.email, email: s.email, name: s.name || s.email, role: s.role }));
    await BE.pullAdmin(state);
    return role;
  };

  /* Orders, chat and customer forms, refreshed while the admin is open. */
  BE.pullAdmin = async function (state) {
    if (!BE.role) return false;
    let changed = false;
    const [o, c, s] = await Promise.all([
      sb.from('orders').select('id,data').order('created_at', { ascending: false }).limit(500),
      sb.from('chat_messages').select('*').order('id', { ascending: false }).limit(1000),
      sb.from('submissions').select('*').order('at', { ascending: false }).limit(500),
    ]);
    if (o.data) {
      const fresh = o.data.map((r) => r.data);
      const before = json(state.orders);
      state.orders = fresh;
      BE.orderHash = {};
      fresh.forEach((x) => { BE.orderHash[x.id] = json(x); });
      if (before !== json(state.orders)) changed = true;
    }
    if (c.data) {
      const msgs = c.data.slice().reverse();
      const meta = state.chatMeta || (state.chatMeta = {});
      const next = msgs.map((m) => {
        if (m.name || m.phone) meta[m.session_id] = Object.assign(meta[m.session_id] || { seen: '' }, m.name ? { name: m.name } : {}, m.phone ? { phone: m.phone } : {});
        return { sid: m.id, sessionId: m.session_id, from: m.sender, text: m.text, at: m.at };
      });
      const local = (state.chat || []).filter((m) => !m.sid);
      if (json(next) !== json((state.chat || []).filter((m) => m.sid))) changed = true;
      state.chat = next.concat(local);
    }
    if (s.data) {
      const keepReturns = (state.returns || []).filter((r) => !r.subId);
      const returns = []; const pendingReviews = []; const inbox = [];
      s.data.forEach((row) => {
        const d = row.data || {};
        if (row.kind === 'return') returns.push(Object.assign({ id: 'RT' + row.id, status: 'Requested', at: String(row.at).slice(0, 10) }, d, { subId: row.id, status: d.status || (row.status === 'new' ? 'Requested' : row.status) }));
        else if (row.kind === 'review') { if (row.status === 'new') pendingReviews.push(Object.assign({ id: 'RV' + row.id, rating: 5, status: 'pending', at: String(row.at).slice(0, 10) }, d, { subId: row.id, status: 'pending' })); }
        else inbox.push({ id: row.id, kind: row.kind, data: d, status: row.status, at: row.at });
      });
      const nextSubs = json([returns, pendingReviews, inbox]);
      if (nextSubs !== BE.lastSubs) changed = true;
      BE.lastSubs = nextSubs;
      state.returns = returns.concat(keepReturns);
      state.reviews = (state.reviews || []).filter((r) => r.status === 'approved' || !r.subId).concat(pendingReviews.filter((p) => !(state.reviews || []).some((r) => r.subId === p.subId && r.status === 'approved')));
      state.inbox = inbox;
      BE.subHash = {};
      returns.forEach((r) => { BE.subHash['r' + r.subId] = json(r); });
      pendingReviews.forEach((r) => { BE.subHash['v' + r.subId] = json(r); });
    }
    return changed;
  };

  /* ---------- writing (staff) ---------- */
  BE.pushPublic = async function (state, force) {
    const { data: cur } = await sb.from('store_docs').select('data').eq('key', 'public').maybeSingle();
    let doc = publicDoc(state);
    if (cur && cur.data && cur.data.products && !force) {
      // keep stock that customers bought since this page loaded
      const srv = stockMap(cur.data.products);
      (state.products || []).forEach((p) => (p.variants || []).forEach((v) => {
        const base = BE.stockBase[v.id]; const now = srv[v.id];
        if (base != null && now != null && now < base) v.stock = Math.max(0, v.stock - (base - now));
      }));
      doc = merge3(BE.lastPublic ? JSON.parse(BE.lastPublic) : {}, publicDoc(state), cur.data);
      applyPublic(state, doc);
    }
    const { error } = await sb.from('store_docs').upsert({ key: 'public', data: doc, updated_at: new Date().toISOString() });
    if (error) throw error;
    BE.lastPublic = json(doc); BE.stockBase = stockMap(state.products); BE.hasPublic = true;
  };
  BE.pushPrivate = async function (state, force) {
    const { data: cur } = await sb.from('store_docs').select('data').eq('key', 'private').maybeSingle();
    let doc = privateDoc(state);
    if (cur && cur.data && !force) {
      if (cur.data.giftCards) {
        const srv = giftMap(cur.data.giftCards);
        (state.giftCards || []).forEach((g) => {
          const base = BE.giftBase[g.code]; const now = srv[g.code];
          if (base != null && now != null && now < base) g.balance = Math.max(0, g.balance - (base - now));
        });
      }
      doc = merge3(BE.lastPrivate ? JSON.parse(BE.lastPrivate) : {}, privateDoc(state), cur.data);
      PRIVATE_KEYS.forEach((k) => { if (doc[k] !== undefined) state[k] = doc[k]; });
    }
    const { error } = await sb.from('store_docs').upsert({ key: 'private', data: doc, updated_at: new Date().toISOString() });
    if (error) throw error;
    BE.lastPrivate = json(doc); BE.giftBase = giftMap(state.giftCards);
  };

  /* Bring in changes other people saved, when this page has nothing unsaved. */
  BE.pullShop = async function (state) {
    if (!BE.role || busy || timer) return false;
    if (json(publicDoc(state)) !== BE.lastPublic) return false;
    const { data } = await sb.from('store_docs').select('data').eq('key', 'public').maybeSingle();
    if (!data || !data.data || !data.data.products) return false;
    if (busy || timer || json(publicDoc(state)) !== BE.lastPublic) return false;
    const before = canon(publicDoc(state));
    if (canon(Object.assign({}, data.data, { reviews: data.data.reviews || [] })) === before) return false;
    applyPublic(state, data.data);
    BE.lastPublic = json(publicDoc(state)); BE.stockBase = stockMap(state.products);
    if (canon(publicDoc(state)) === before) return false;
    return true;
  };

  let timer = null; let busy = false; let again = false; let stateRef = null;
  BE.queuePush = function (state) {
    if (!BE.role) return;
    stateRef = state;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; flush(); }, 700);
  };
  async function flush() {
    if (busy) { again = true; return; }
    busy = true;
    const state = stateRef;
    try {
      if (json(publicDoc(state)) !== BE.lastPublic) await BE.pushPublic(state);
      if (json(privateDoc(state)) !== BE.lastPrivate) await BE.pushPrivate(state);
      // orders the staff changed (status, payment check, courier) or created (POS)
      const rows = (state.orders || []).filter((o) => o && o.id && BE.orderHash[o.id] !== json(o))
        .map((o) => ({ id: o.id, phone: String((o.customer && o.customer.phone) || ''), status: o.status || 'Placed', trx_id: o.manualPay && o.manualPay.trxId ? o.manualPay.trxId : null, data: o, updated_at: new Date().toISOString() }));
      if (rows.length) {
        const { error } = await sb.from('orders').upsert(rows);
        if (error) throw error;
        rows.forEach((r) => { BE.orderHash[r.id] = json(r.data); });
      }
      // staff replies in live chat
      const out = (state.chat || []).filter((m) => !m.sid && m.from === 'agent');
      for (const m of out) {
        const { data, error } = await sb.from('chat_messages').insert({ session_id: m.sessionId, sender: 'agent', text: m.text }).select('id').single();
        if (error) throw error;
        m.sid = data.id;
      }
      // return requests and reviews the staff handled
      for (const r of (state.returns || []).filter((x) => x.subId && BE.subHash['r' + x.subId] !== json(x))) {
        await sb.from('submissions').update({ data: r, status: r.status === 'Requested' ? 'new' : String(r.status).toLowerCase() }).eq('id', r.subId);
        BE.subHash['r' + r.subId] = json(r);
      }
      for (const r of (state.reviews || []).filter((x) => x.subId && BE.subHash['v' + x.subId] && BE.subHash['v' + x.subId] !== json(x))) {
        await sb.from('submissions').update({ status: r.status === 'approved' ? 'approved' : 'rejected' }).eq('id', r.subId);
        delete BE.subHash['v' + r.subId];
      }
      if (window.RELAXO_SYNC_STATUS) window.RELAXO_SYNC_STATUS('ok');
    } catch (e) {
      console.warn('Save to database failed', e);
      if (window.RELAXO_SYNC_STATUS) window.RELAXO_SYNC_STATUS('error', errText(e));
    }
    busy = false;
    if (again) { again = false; flush(); }
  }
  BE.flushNow = () => { clearTimeout(timer); timer = null; return flush(); };

  /* ---------- staff accounts ---------- */
  BE.signIn = async (email, password) => {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Email not confirmed' ? 'Open the confirmation email we sent you first, then sign in.' : 'Wrong email or password.');
  };
  BE.signUp = async (email, password) => {
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + '/?admin=1' } });
    if (error) throw new Error(/registered/i.test(errText(error)) ? 'This email already has a password. Use Sign in, or Forgot password.' : /staff list|database error/i.test(errText(error)) ? 'This email is not on the staff list. Ask the owner to add it first.' : errText(error));
    if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('This email already has a password. Use Sign in, or Forgot password.');
    return !!(data && data.session);
  };
  BE.resetPassword = async (email) => {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/?admin=1&reset=1' });
    if (error) throw new Error(errText(error));
  };
  BE.updatePassword = async (password) => {
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw new Error(errText(error));
  };
  BE.signOut = async () => { await sb.auth.signOut(); BE.role = null; BE.email = ''; };
  BE.addStaff = async (email, name, role) => {
    const { error } = await sb.from('staff').upsert({ email: email.toLowerCase(), name, role });
    if (error) throw new Error(errText(error));
  };
  BE.removeStaff = async (email) => {
    const { error } = await sb.from('staff').delete().eq('email', email);
    if (error) throw new Error(errText(error));
  };

  /* ---------- customer accounts (phone + password) ---------- */
  const CKEY = 'relaxo-customer';
  BE.customer = () => { try { return JSON.parse(localStorage.getItem(CKEY) || 'null'); } catch (e) { return null; } };
  const keepCustomer = (c) => { try { if (c) localStorage.setItem(CKEY, JSON.stringify(c)); else localStorage.removeItem(CKEY); } catch (e) { /* ignore */ } };
  BE.customerAfterOrder = async (orderId, phone) => {
    const { data, error } = await sb.rpc('customer_after_order', { p_order: orderId, p_phone: phone, p_password: null });
    if (error) throw new Error(errText(error));
    if (data && data.token) keepCustomer({ token: data.token, name: data.name, phone: data.phone });
    return data || {};
  };
  BE.customerLogin = async (phone, orderId) => {
    const { data, error } = await sb.rpc('customer_login_order', { p_phone: phone, p_order: orderId });
    if (error) throw new Error(errText(error));
    keepCustomer({ token: data.token, name: data.name, phone: data.phone });
    return data;
  };
  BE.customerOrders = async () => {
    const c = BE.customer();
    if (!c) return null;
    const { data, error } = await sb.rpc('customer_orders', { p_token: c.token });
    if (error) { if (/sign in/i.test(errText(error))) keepCustomer(null); throw new Error(errText(error)); }
    keepCustomer(Object.assign(c, { name: data.name, phone: data.phone, email: data.email, address: data.address || {} }));
    return data;
  };
  BE.customerLoginPw = async (phone, password) => {
    const { data, error } = await sb.rpc('customer_login', { p_phone: phone, p_password: password });
    if (error) throw new Error(errText(error));
    keepCustomer({ token: data.token, name: data.name, phone: data.phone });
    return data;
  };
  BE.customerSaveProfile = async (name, email, address) => {
    const c = BE.customer();
    const { error } = await sb.rpc('customer_profile_save', { p_token: c ? c.token : '', p_name: name, p_email: email, p_address: address });
    if (error) throw new Error(errText(error));
    keepCustomer(Object.assign(c, { name, email, address }));
  };
  BE.customerRemovePassword = async (oldPw) => {
    const c = BE.customer();
    const { error } = await sb.rpc('customer_remove_password', { p_token: c ? c.token : '', p_old: oldPw });
    if (error) throw new Error(errText(error));
  };
  BE.customerLogout = async () => { const c = BE.customer(); keepCustomer(null); if (c) await sb.rpc('customer_logout', { p_token: c.token }); };
  BE.customerSetPassword = async (oldPw, newPw) => {
    const c = BE.customer();
    const { error } = await sb.rpc('customer_set_password', { p_token: c ? c.token : '', p_old: oldPw, p_new: newPw });
    if (error) throw new Error(errText(error));
  };

  BE.deleteOrder = async (id) => {
    const { error, count } = await sb.from('orders').delete({ count: 'exact' }).eq('id', id);
    if (error) throw new Error(errText(error));
    if (!count) throw new Error('Only the Owner or a Manager can delete orders.');
    delete BE.orderHash[id];
  };
  /* ---------- staff: alerts, received payments, customers ---------- */
  BE.alertSettings = async () => {
    const { data, error } = await sb.from('alert_settings').select('data').eq('id', 1).maybeSingle();
    if (error) throw new Error(errText(error));
    return (data && data.data) || {};
  };
  BE.saveAlertSettings = async (patch) => {
    const cur = await BE.alertSettings();
    const { error } = await sb.from('alert_settings').update({ data: Object.assign(cur, patch), updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) throw new Error(errText(error));
  };
  BE.alertTest = async () => { const { data, error } = await sb.rpc('alert_test'); if (error) throw new Error(errText(error)); return data; };
  BE.alertRecent = async () => { const { data, error } = await sb.rpc('alert_recent'); if (error) throw new Error(errText(error)); return data || []; };
  BE.paymentsIn = async () => {
    const { data, error } = await sb.from('payments_in').select('*').order('id', { ascending: false }).limit(30);
    if (error) throw new Error(errText(error));
    return data || [];
  };
  BE.customers = async () => {
    const { data, error } = await sb.from('customers').select('phone,name,email,created_at,last_login').order('created_at', { ascending: false }).limit(500);
    if (error) throw new Error(errText(error));
    return data || [];
  };
  BE.resetCustomer = async (phone, pw) => { const { error } = await sb.rpc('staff_reset_customer', { p_phone: phone, p_new: pw }); if (error) throw new Error(errText(error)); };

  /* ---------- customers ---------- */
  BE.placeOrder = async (payload) => {
    const { data, error } = await sb.rpc('place_order', { p: payload });
    if (error) throw new Error(errText(error));
    return data;
  };
  BE.track = async (id, phone) => {
    const { data, error } = await sb.rpc('track_order', { p_id: id, p_phone: phone });
    if (error) throw new Error(errText(error));
    return data;
  };
  BE.giftBalance = async (code) => {
    const { data, error } = await sb.rpc('gift_balance', { p_code: code });
    if (error) return null;
    return data;
  };
  BE.reviewPhoto = async (path, dataUrl) => { // customers may only add photos to the "reviews" folder (v10_review_photos.sql)
    const blob = await (await fetch(dataUrl)).blob();
    const r = await viaDoor(cfg.url + '/storage/v1/object/reviews/' + path, { method: 'POST', headers: Object.assign({ 'Content-Type': 'image/jpeg', 'cache-control': 'max-age=31536000' }, hdr), body: blob });
    if (!r.ok) throw new Error('The photos could not be sent. Try again, or remove them and send your review.');
  };
  BE.dropReviewPhotos = async (list) => { const all = []; (list || []).forEach((x) => all.push(x, x.replace(/\.jpg$/, '-s.jpg'))); if (all.length) await sb.storage.from('reviews').remove(all); };
  BE.submit = async (kind, data) => {
    const { error } = await sb.rpc('submit_form', { p_kind: kind, p_data: data });
    if (error) throw new Error(errText(error));
  };
  BE.chatSend = async (session, sender, text, name, phone) => {
    const { error } = await sb.rpc('chat_send', { p_session: session, p_sender: sender, p_text: text, p_name: name || null, p_phone: phone || null });
    if (error) throw new Error(errText(error));
  };
  BE.chatPull = async (state, session) => {
    const mine = (state.chat || []).filter((m) => m.sessionId === session && m.sid);
    const after = mine.reduce((a, m) => Math.max(a, m.sid), 0);
    const { data, error } = await sb.rpc('chat_get', { p_session: session, p_after: after });
    if (error || !data || !data.length) return false;
    state.chat = (state.chat || []).filter((m) => !(m.sessionId === session && !m.sid));
    data.forEach((m) => state.chat.push({ sid: m.id, sessionId: m.session_id, from: m.sender, text: m.text, at: m.at }));
    return true;
  };

  /* ---------- v6: ad landing pages, incomplete checkouts, Facebook, Steadfast ---------- */
  BE.version = async () => { const r = await viaDoor(cfg.url + '/rest/v1/rpc/relaxo_version', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, hdr), body: '{}' }); return r.ok ? Number(await r.json()) || 0 : 0; };
  BE.saveDraft = async (session, phone, name, data) => { const { error } = await sb.rpc('save_draft', { p_session: session, p_phone: phone, p_name: name, p_data: data }); if (error) throw new Error(errText(error)); };
  BE.visitPing = (p, leaving) => { try { const c = window.RELAXO_SUPABASE; viaDoor(c.url + '/rest/v1/rpc/visit_ping', { method: 'POST', keepalive: !!leaving, headers: { apikey: c.publishableKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ p }) }).catch(() => {}); } catch (e) { /* never disturb the shop */ } };
  BE.visitReport = async (from, to) => { const { data, error } = await sb.rpc('visit_report', { p_from: from, p_to: to }); if (error) throw new Error(/Could not find the function|does not exist|schema cache/i.test(errText(error)) ? 'NEEDS_V9' : errText(error)); return data; };
  BE.landingView = async (slug) => { await sb.rpc('landing_view', { p_slug: slug }); };
  BE.drafts = async () => {
    const { data, error } = await sb.from('checkout_drafts').select('*').order('updated_at', { ascending: false }).limit(300);
    if (error) throw new Error(/relation|does not exist|schema cache/i.test(errText(error)) ? 'NEEDS_V6' : errText(error));
    return data || [];
  };
  BE.draftUpdate = async (session, patch) => { const { error } = await sb.from('checkout_drafts').update(Object.assign({ updated_at: new Date().toISOString() }, patch)).eq('session_id', session); if (error) throw new Error(errText(error)); };
  BE.draftDelete = async (session) => { const { error } = await sb.from('checkout_drafts').delete().eq('session_id', session); if (error) throw new Error(errText(error)); };
  BE.landingStats = async () => {
    const { data, error } = await sb.from('landing_stats').select('slug,day,views').order('day', { ascending: false }).limit(2000);
    if (error) throw new Error(/relation|does not exist|schema cache/i.test(errText(error)) ? 'NEEDS_V6' : errText(error));
    return data || [];
  };
  const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw new Error(/Could not find the function|does not exist/i.test(errText(error)) ? 'The database needs the v6 update first (supabase/v6_growth.sql).' : errText(error)); return data; };
  BE.capiTest = () => rpc('fb_capi_test');
  BE.steadfastSend = (id) => rpc('steadfast_send', { p_order: id });
  BE.steadfastCheck = () => rpc('steadfast_check');
  BE.steadfastSync = () => rpc('steadfast_sync');
  BE.steadfastTest = () => rpc('steadfast_test');
  BE.steadfastAnswer = (id) => rpc('steadfast_answer', { p_id: id });

  /* ---------- photos ---------- */
  BE.storeImage = async (dataUrl, folder) => {
    if (!BE.role || !/^data:/.test(String(dataUrl))) return dataUrl;
    const dir = folder || 'misc'; const id = `${dir}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const put = async (path, blob) => {
      const { error } = await sb.storage.from('media').upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (error) throw new Error('Photo upload failed: ' + errText(error));
      return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
    };
    const small = { products: 450, landing: 450, posters: 900, categories: 240 }[dir];
    if (!small) { const blob = await (await fetch(dataUrl)).blob(); return put(`${id}.${blob.type === 'image/png' ? 'png' : 'jpg'}`, blob); }
    // two copies in a light format: a full one and a small one for phones (see photo() in app.js)
    const img = new Image(); img.src = dataUrl; await img.decode();
    const make = (w, type, q) => new Promise((ok) => { const k = Math.min(1, w / img.naturalWidth); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); c.toBlob(ok, type, q); });
    let type = 'image/webp'; let big = await make(9999, type, 0.8);
    if (!big || big.type !== type) { type = 'image/jpeg'; big = await make(9999, type, 0.8); }
    const ext = type === 'image/webp' ? 'webp' : 'jpg'; const tiny = await make(small, type, 0.76);
    await put(`${id}.w-s.${ext}`, tiny);
    return put(`${id}.w.${ext}`, big);
  };

  /* Links in confirmation and password emails come back here. */
  function onAuth(event) {
    if (event === 'PASSWORD_RECOVERY') setTimeout(() => { location.hash = '#/admin/password'; }, 50);
    else if (event === 'SIGNED_IN' && /[?&]admin=1/.test(location.search) && !/#\/admin/.test(location.hash)) {
      setTimeout(() => { location.hash = /reset=1/.test(location.search) ? '#/admin/password' : '#/admin'; }, 50);
    }
  }

  window.RELAXO_BE = BE;
})();
