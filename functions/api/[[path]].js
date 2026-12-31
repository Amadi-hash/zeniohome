/* Zenio Home backend API — Cloudflare Pages Functions + D1.
   Routes under /api/* :
     POST /api/auth/register {name,email,password} -> {token, account}
     POST /api/auth/login    {email,password}      -> {token, account}
     GET  /api/auth/me       (Bearer token)        -> {account, addresses, orders, lists, searches}
     POST /api/addresses     {label,country,address}
     DELETE /api/addresses/:id
     POST /api/orders        {name,email,country,address,notes,shipMethod,items[{id,title,qty,priceUSD}],subtotalUSD,shipUSD,protectionUSD,taxUSD,totalUSD}
     GET  /api/orders/track?ref=ZH-..&email=..      -> {order}
     POST /api/wishlist/sync {ownerKey, lists:{name:[productId]}}   (guest + account merge)
     POST /api/messages      {type,name,email,subject,payload}
     GET  /api/reviews?product=ID                 -> {reviews:[...]}
     POST /api/reviews       {product,name,stars,text}
     POST /api/subscribe     {email}
     POST /api/searches      {ownerKey,label,state}
     GET  /api/searches?ownerKey=..
     POST /api/admin/order   {adminKey, ref, stage?, status?, paymentStatus?, paymentProvider?, paymentRef?, paymentLink?}
   Passwords: PBKDF2-SHA256 (100k iterations, random salt), sessions are random
   tokens stored hashed. No card data is ever accepted or stored here —
   payments happen on the provider's hosted page (payment link). */

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
});
const err = (msg, status = 400) => json({ error: msg }, status);
const enc = new TextEncoder();

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function randHex(bytes = 16) {
  const a = new Uint8Array(bytes); crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from(Buffer.from(saltHex, 'hex'));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function readJson(req) { try { return await req.json(); } catch { return {}; } }
const cleanEmail = e => String(e || '').trim().toLowerCase();
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

async function accountFromToken(env, req) {
  const h = req.headers.get('authorization') || '';
  const token = h.replace(/^Bearer\s+/i, '').trim();
  if (!token || !env.DB) return null;
  const th = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT a.id, a.name, a.email, a.created_at FROM sessions s JOIN accounts a ON a.id = s.account_id
     WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
  ).bind(th).first();
  return row || null;
}
async function newSession(env, accountId) {
  const token = randHex(32);
  const th = await sha256Hex(token);
  await env.DB.prepare(`INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, datetime('now','+30 days'))`)
    .bind(th, accountId).run();
  return token;
}
function publicAccount(a) { return a ? { id: a.id, name: a.name, email: a.email, createdAt: a.created_at } : null; }

async function handleAuth(env, req, seg) {
  const body = await readJson(req);
  if (seg[2] === 'register' && req.method === 'POST') {
    const name = String(body.name || '').trim();
    const email = cleanEmail(body.email);
    const password = String(body.password || '');
    if (!name || !emailOk(email) || password.length < 6) return err('Name, a valid email and a password of 6+ characters are required.');
    const existing = await env.DB.prepare('SELECT id FROM accounts WHERE email = ?').bind(email).first();
    if (existing) return err('An account with this email already exists. Please sign in.', 409);
    const salt = randHex(16);
    const hash = await hashPassword(password, salt);
    const r = await env.DB.prepare('INSERT INTO accounts (name, email, pass_hash, salt) VALUES (?, ?, ?, ?) RETURNING id, name, email, created_at')
      .bind(name, email, hash, salt).first();
    const token = await newSession(env, r.id);
    return json({ token, account: publicAccount(r) }, 201);
  }
  if (seg[2] === 'login' && req.method === 'POST') {
    const email = cleanEmail(body.email);
    const password = String(body.password || '');
    const row = await env.DB.prepare('SELECT * FROM accounts WHERE email = ?').bind(email).first();
    if (!row) return err('No account found for that email.', 401);
    const hash = await hashPassword(password, row.salt);
    if (hash !== row.pass_hash) return err('Incorrect password.', 401);
    const token = await newSession(env, row.id);
    return json({ token, account: publicAccount(row) });
  }
  if (seg[2] === 'me' && req.method === 'GET') {
    const acc = await accountFromToken(env, req);
    if (!acc) return err('Not signed in.', 401);
    const addresses = await env.DB.prepare('SELECT id, label, country, address FROM addresses WHERE account_id = ? ORDER BY id').bind(acc.id).all();
    const orders = await env.DB.prepare('SELECT * FROM orders WHERE email = ? ORDER BY created_at DESC').bind(acc.email).all();
    const lists = await env.DB.prepare(
      `SELECT l.name, i.product_id FROM wishlist_lists l LEFT JOIN wishlist_items i ON i.list_id = l.id
       WHERE l.account_id = ? ORDER BY l.id, i.product_id`).bind(acc.id).all();
    const listMap = {};
    for (const r of lists.results) { (listMap[r.name] = listMap[r.name] || []).push(r.product_id); }
    const searches = await env.DB.prepare('SELECT id, label, state_json, created_at FROM saved_searches WHERE account_id = ? ORDER BY id DESC').bind(acc.id).all();
    return json({
      account: publicAccount(acc),
      addresses: addresses.results,
      orders: orders.results.map(mapOrder),
      lists: listMap,
      searches: searches.results.map(s => ({ id: s.id, label: s.label, state: JSON.parse(s.state_json || '{}'), at: s.created_at }))
    });
  }
  return err('Unknown auth route.', 404);
}

function mapOrder(r) {
  if (!r) return null;
  return {
    ref: r.ref, name: r.name, email: r.email, country: r.country, address: r.address, notes: r.notes,
    shipMethod: r.ship_method, shipUSD: r.ship_usd, protectionUSD: r.protection_usd, taxUSD: r.tax_usd,
    subtotalUSD: r.subtotal_usd, totalUSD: r.total_usd,
    items: JSON.parse(r.items_json || '[]'), status: r.status, stage: r.stage,
    timeline: JSON.parse(r.timeline_json || '[]'),
    paymentStatus: r.payment_status, paymentProvider: r.payment_provider, paymentRef: r.payment_ref,
    createdAt: r.created_at, updatedAt: r.updated_at
  };
}

async function handleOrders(env, req, seg, url) {
  if (seg[2] === 'track' && req.method === 'GET') {
    const ref = (url.searchParams.get('ref') || '').trim().toUpperCase();
    const email = cleanEmail(url.searchParams.get('email'));
    if (!ref || !emailOk(email)) return err('Order reference and email are required.');
    const row = await env.DB.prepare('SELECT * FROM orders WHERE ref = ? AND lower(email) = ?').bind(ref, email).first();
    if (!row) return err('No order matches that reference and email.', 404);
    return json({ order: mapOrder(row) });
  }
  if (seg[2] === undefined && req.method === 'POST') {
    const b = await readJson(req);
    const email = cleanEmail(b.email);
    const items = Array.isArray(b.items) ? b.items.filter(i => i && i.id) : [];
    if (!String(b.name || '').trim() || !emailOk(email) || !items.length) return err('Name, a valid email and at least one item are required.');
    const ref = 'ZH-' + Date.now().toString(36).toUpperCase() + randHex(2).toUpperCase();
    const timeline = [
      { label: 'Order request received', at: new Date().toISOString(), done: true },
      { label: 'Availability & shipping confirmed by our team', at: null, done: false },
      { label: 'Payment link sent — nothing charged yet', at: null, done: false },
      { label: 'Payment received — production / preparation', at: null, done: false },
      { label: 'Shipped with tracking', at: null, done: false },
      { label: 'Delivered', at: null, done: false },
    ];
    const acc = await accountFromToken(env, req);
    const r = await env.DB.prepare(
      `INSERT INTO orders (ref, name, email, country, address, notes, ship_method, ship_usd, protection_usd, tax_usd, subtotal_usd, total_usd, items_json, status, stage, timeline_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?) RETURNING *`
    ).bind(
      ref, String(b.name).trim(), email, b.country || '', b.address || '', b.notes || '',
      b.shipMethod || 'parcel', Math.round(+b.shipUSD || 0), Math.round(+b.protectionUSD || 0),
      Math.round(+b.taxUSD || 0), Math.round(+b.subtotalUSD || 0), Math.round(+b.totalUSD || 0),
      JSON.stringify(items), 'Received — awaiting availability & shipping confirmation', JSON.stringify(timeline)
    ).first();
    return json({ order: mapOrder(r) }, 201);
  }
  return err('Unknown orders route.', 404);
}

async function handleWishlist(env, req, seg) {
  if (seg[2] === 'sync' && req.method === 'POST') {
    const b = await readJson(req);
    const acc = await accountFromToken(env, req);
    const ownerKey = acc ? ('acct:' + acc.id) : String(b.ownerKey || 'guest');
    const lists = (b.lists && typeof b.lists === 'object') ? b.lists : {};
    for (const [name, ids] of Object.entries(lists)) {
      if (!Array.isArray(ids)) continue;
      const lname = String(name).slice(0, 80);
      await env.DB.prepare('INSERT INTO wishlist_lists (account_id, owner_key, name) VALUES (?, ?, ?) ON CONFLICT(owner_key, name) DO NOTHING')
        .bind(acc ? acc.id : null, ownerKey, lname).run();
      const lrow = await env.DB.prepare('SELECT id FROM wishlist_lists WHERE owner_key = ? AND name = ?').bind(ownerKey, lname).first();
      if (!lrow) continue;
      for (const pid of ids.slice(0, 500)) {
        await env.DB.prepare('INSERT OR IGNORE INTO wishlist_items (list_id, product_id) VALUES (?, ?)').bind(lrow.id, String(pid)).run();
      }
    }
    return json({ ok: true });
  }
  return err('Unknown wishlist route.', 404);
}

async function handleMessages(env, req) {
  const b = await readJson(req);
  const type = String(b.type || 'contact').slice(0, 40);
  await env.DB.prepare('INSERT INTO messages (type, name, email, subject, payload_json) VALUES (?, ?, ?, ?, ?)')
    .bind(type, b.name || null, cleanEmail(b.email) || null, b.subject || null, JSON.stringify(b.payload || b)).run();
  return json({ ok: true }, 201);
}

async function handleReviews(env, req, url) {
  if (req.method === 'GET') {
    const pid = url.searchParams.get('product') || '';
    const rows = pid
      ? await env.DB.prepare('SELECT name, stars, text, created_at FROM reviews WHERE product_id = ? ORDER BY id DESC LIMIT 50').bind(pid).all()
      : { results: [] };
    return json({ reviews: rows.results.map(r => ({ name: r.name, stars: r.stars, text: r.text, when: r.created_at })) });
  }
  const b = await readJson(req);
  const stars = Math.max(1, Math.min(5, Math.round(+b.stars || 5)));
  if (!b.product || !String(b.name || '').trim() || !String(b.text || '').trim()) return err('Product, name and review text are required.');
  await env.DB.prepare('INSERT INTO reviews (product_id, name, stars, text) VALUES (?, ?, ?, ?)')
    .bind(String(b.product), String(b.name).trim().slice(0, 80), stars, String(b.text).trim().slice(0, 2000)).run();
  return json({ ok: true }, 201);
}

async function handleSearches(env, req, url) {
  const acc = await accountFromToken(env, req);
  if (req.method === 'GET') {
    const ownerKey = acc ? ('acct:' + acc.id) : (url.searchParams.get('ownerKey') || 'guest');
    const rows = await env.DB.prepare('SELECT id, label, state_json, created_at FROM saved_searches WHERE owner_key = ? ORDER BY id DESC').bind(ownerKey).all();
    return json({ searches: rows.results.map(s => ({ id: s.id, label: s.label, state: JSON.parse(s.state_json || '{}'), at: s.created_at })) });
  }
  const b = await readJson(req);
  const ownerKey = acc ? ('acct:' + acc.id) : String(b.ownerKey || 'guest');
  const r = await env.DB.prepare('INSERT INTO saved_searches (account_id, owner_key, label, state_json) VALUES (?, ?, ?, ?) RETURNING id')
    .bind(acc ? acc.id : null, ownerKey, String(b.label || 'Search').slice(0, 120), JSON.stringify(b.state || {})).first();
  return json({ id: r.id }, 201);
}

async function handleAdmin(env, req, seg) {
  if (seg[2] !== 'order' || req.method !== 'POST') return err('Unknown admin route.', 404);
  const b = await readJson(req);
  const adminKey = env.ADMIN_KEY || '';
  if (!adminKey || String(b.adminKey || '') !== adminKey) return err('Forbidden.', 403);
  const ref = String(b.ref || '').trim().toUpperCase();
  if (!ref) return err('Order ref required.');
  const row = await env.DB.prepare('SELECT * FROM orders WHERE ref = ?').bind(ref).first();
  if (!row) return err('Order not found.', 404);
  const timeline = JSON.parse(row.timeline_json || '[]');
  let stage = row.stage, status = row.status;
  if (typeof b.stage === 'number') {
    stage = Math.max(0, Math.min(5, b.stage));
    timeline.forEach((t, i) => { t.done = i <= stage; if (i === stage && !t.at) t.at = new Date().toISOString(); });
  }
  if (b.status) status = String(b.status).slice(0, 160);
  const payStatus = b.paymentStatus ? String(b.paymentStatus).slice(0, 40) : row.payment_status;
  const payProvider = b.paymentProvider ? String(b.paymentProvider).slice(0, 40) : row.payment_provider;
  const payRef = b.paymentRef ? String(b.paymentRef).slice(0, 120) : row.payment_ref;
  const upd = await env.DB.prepare(
    `UPDATE orders SET stage = ?, status = ?, timeline_json = ?, payment_status = ?, payment_provider = ?, payment_ref = ?, updated_at = datetime('now') WHERE ref = ? RETURNING *`
  ).bind(stage, status, JSON.stringify(timeline), payStatus, payProvider, payRef, ref).first();
  return json({ order: mapOrder(upd), paymentLink: b.paymentLink || null });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const seg = url.pathname.split('/').filter(Boolean); // ['api', ...]
  try {
    if (!env.DB) return err('Backend database is not configured yet.', 503);
    if (seg[1] === 'auth') return await handleAuth(env, request, seg);
    if (seg[1] === 'orders') return await handleOrders(env, request, seg, url);
    if (seg[1] === 'wishlist') return await handleWishlist(env, request, seg);
    if (seg[1] === 'messages') return await handleMessages(env, request);
    if (seg[1] === 'reviews') return await handleReviews(env, request, url);
    if (seg[1] === 'searches') return await handleSearches(env, request, url);
    if (seg[1] === 'admin') return await handleAdmin(env, request, seg);
    if (seg[1] === 'subscribe' && request.method === 'POST') {
      const b = await readJson(request);
      const email = cleanEmail(b.email);
      if (!emailOk(email)) return err('A valid email is required.');
      await env.DB.prepare('INSERT INTO subscribers (email) VALUES (?) ON CONFLICT(email) DO NOTHING').bind(email).run();
      return json({ ok: true }, 201);
    }
    if (seg[1] === 'addresses' && request.method === 'POST') {
      const acc = await accountFromToken(env, request);
      if (!acc) return err('Sign in required.', 401);
      const b = await readJson(request);
      if (!String(b.address || '').trim()) return err('Address is required.');
      const r = await env.DB.prepare('INSERT INTO addresses (account_id, label, country, address) VALUES (?, ?, ?, ?) RETURNING id')
        .bind(acc.id, b.label || null, b.country || null, String(b.address).trim()).first();
      return json({ id: r.id }, 201);
    }
    if (seg[1] === 'addresses' && request.method === 'DELETE') {
      const acc = await accountFromToken(env, request);
      if (!acc) return err('Sign in required.', 401);
      const id = +seg[2];
      await env.DB.prepare('DELETE FROM addresses WHERE id = ? AND account_id = ?').bind(id, acc.id).run();
      return json({ ok: true });
    }
    if (seg[1] === 'health') return json({ ok: true, service: 'zeniohome-api' });
    return err('Not found.', 404);
  } catch (e) {
    return err('Server error: ' + (e && e.message ? e.message : 'unknown'), 500);
  }
}
