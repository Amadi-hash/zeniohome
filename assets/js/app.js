/* Zenio Home — zeniohome.com — local-first storefront
   Catalogue source: data/catalogue.json (sample data; replace with licensed feed / direct-producer import).
   Cart + order requests persist in localStorage. No payment is taken in this build:
   checkout creates a confirmed order request for our team to verify availability, price and shipping. */
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const money = n => '$' + Number(n).toLocaleString('en-US');
const GLYPH = { Lighting:'✦', Furniture:'❖', Art:'◎' };
const SUBGLYPH = { Pendants:'✦', 'Floor Lamps':'◐', 'Table Lamps':'◑', 'Wall Lights':'◒', Chandeliers:'✧',
  Seating:'❖', Tables:'▭', Storage:'▦', Paintings:'◎', Sculpture:'◍', 'Prints & Posters':'▣', Ceramics:'◯' };

let PRODUCTS = [];
let cart = JSON.parse(localStorage.getItem('zh_cart') || '{}');
let activeDept = 'All';
let detailId = null;

async function loadCatalogue(){
  try{
    const res = await fetch('data/catalogue.json');
    const data = await res.json();
    PRODUCTS = data.products || [];
  }catch(e){ PRODUCTS = []; }
}

function saveCart(){ localStorage.setItem('zh_cart', JSON.stringify(cart)); renderCartCount(); }
function cartItems(){ return Object.entries(cart).map(([id,qty]) => ({p:PRODUCTS.find(x=>x.id===id), qty})).filter(x=>x.p); }
function cartCount(){ return cartItems().reduce((a,x)=>a+x.qty,0); }
function cartTotal(){ return cartItems().reduce((a,x)=>a+x.p.priceUSD*x.qty,0); }

function toast(msg){
  const t = $('#toast'); t.textContent = msg; t.style.display='block';
  clearTimeout(t._h); t._h = setTimeout(()=>t.style.display='none', 3200);
}

function renderCartCount(){
  $$('.cart-count').forEach(el=>el.textContent = cartCount());
}

function thumbHTML(p, big=false){
  const g = SUBGLYPH[p.subcategory] || GLYPH[p.department] || '✦';
  const img = p.image ? `<img src="${p.image}" alt="${p.title.replace(/"/g,'&quot;')}" loading="lazy" onerror="this.remove()">` : '';
  return `<div class="thumb ${p.department.toLowerCase()}">
    <span class="glyph-fallback" aria-hidden="true">${g}</span>
    ${img}
    ${p.badge?`<span class="badge">${p.badge}</span>`:''}
    ${p.sample?`<span class="sample-flag">SAMPLE</span>`:''}
    </div>`;
}

function cardHTML(p){
  const was = p.compareAtUSD ? `<span class="was">${money(p.compareAtUSD)}</span>` : '';
  return `<article class="card">
    ${thumbHTML(p)}
    <div class="card-body">
      <span class="dept">${p.department} · ${p.subcategory}</span>
      <span class="maker">${p.maker} · ${p.era}</span>
      <h3><a href="#product/${p.id}">${p.title}</a></h3>
      <div class="price">${was}${money(p.priceUSD)}</div>
      <span class="lead">${p.leadTimeDays}</span>
    </div>
    <div class="card-actions">
      <button class="btn alt" data-add="${p.id}">Add to bag</button>
      <a class="btn" href="#product/${p.id}">View piece</a>
    </div></article>`;
}

function filteredProducts(){
  const q = ($('#q')?.value || '').toLowerCase();
  const dept = $('#f-dept')?.value || activeDept;
  const sub = $('#f-sub')?.value || 'All';
  const era = $('#f-era')?.value || 'All';
  const max = Number($('#f-max')?.value || 0);
  const readyOnly = $('#f-ready')?.checked;
  const sort = $('#f-sort')?.value || 'featured';
  let list = PRODUCTS.filter(p =>
    (dept==='All' || p.department===dept) &&
    (sub==='All' || p.subcategory===sub) &&
    (era==='All' || p.era===era) &&
    (!max || p.priceUSD<=max) &&
    (!readyOnly || /ready to ship/i.test(p.leadTimeDays)) &&
    (!q || `${p.title} ${p.maker} ${p.subcategory} ${p.materials}`.toLowerCase().includes(q))
  );
  if(sort==='price-asc') list.sort((a,b)=>a.priceUSD-b.priceUSD);
  if(sort==='price-desc') list.sort((a,b)=>b.priceUSD-a.priceUSD);
  if(sort==='title') list.sort((a,b)=>a.title.localeCompare(b.title));
  return list;
}

function fillSubcategories(){
  const dept = $('#f-dept')?.value || 'All';
  const subs = [...new Set(PRODUCTS.filter(p=>dept==='All'||p.department===dept).map(p=>p.subcategory))].sort();
  $('#f-sub').innerHTML = `<option value="All">All subcategories</option>` + subs.map(s=>`<option>${s}</option>`).join('');
}

function renderShop(){
  const list = filteredProducts();
  $('#result-count').textContent = `${list.length} piece${list.length===1?'':'s'}`;
  $('#grid').innerHTML = list.length ? list.map(cardHTML).join('')
    : `<div class="empty" style="grid-column:1/-1">No pieces match those filters yet.<br>Try widening the price range or clearing the search.</div>`;
  $$('#grid [data-add]').forEach(b=>b.addEventListener('click',()=>addToCart(b.dataset.add)));
}

function renderFeatured(){
  const feat = PRODUCTS.filter(p=>p.badge).slice(0,4);
  $('#featured-grid').innerHTML = feat.map(cardHTML).join('');
  $$('#featured-grid [data-add]').forEach(b=>b.addEventListener('click',()=>addToCart(b.dataset.add)));
  const depts = ['Lighting','Furniture','Art'];
  const heroImg = PRODUCTS.find(p=>p.department==='Lighting' && p.image)?.image;
  if(heroImg){ const h=$('#hero-img'); if(h) h.src = heroImg; }
  const storyImg = PRODUCTS.find(p=>p.department==='Furniture' && p.image)?.image;
  if(storyImg){ const s=$('#story-img'); if(s) s.src = storyImg; }
  $('#dept-grid').innerHTML = depts.map(d=>{
    const n = PRODUCTS.filter(p=>p.department===d).length;
    const desc = {Lighting:'Pendants, chandeliers, floor and table lamps — new and vintage, rewired where applicable.',
      Furniture:'Seating, tables and storage — made to order by specialist makers, plus restored vintage pieces.',
      Art:'Original paintings, sculpture, ceramics and vintage prints, each with provenance notes.'}[d];
    const tileImg = PRODUCTS.find(p=>p.department===d && p.image)?.image;
    return `<a class="dept-tile" href="#shop" data-dept-link="${d}">
      <span class="tile-fallback" aria-hidden="true">${GLYPH[d]}</span>
      ${tileImg?`<img src="${tileImg}" alt="${d}" loading="lazy" onerror="this.remove()">`:''}
      <span class="tile-label"><h3>${d}</h3><p>${desc}</p><span class="tile-count">Browse ${d} · ${n} pieces →</span></span>
    </a>`;
  }).join('');
  $$('[data-dept-link]').forEach(a=>a.addEventListener('click',()=>{
    activeDept = a.dataset.deptLink;
    const sel = $('#f-dept'); if(sel){ sel.value = activeDept; fillSubcategories(); }
    renderShop(); markNav();
  }));
}

function addToCart(id, qty=1){
  cart[id] = (cart[id]||0) + qty;
  saveCart();
  const p = PRODUCTS.find(x=>x.id===id);
  toast(`Added “${p.title}” to your cart.`);
}

function renderDetail(id){
  const p = PRODUCTS.find(x=>x.id===id);
  detailId = id;
  if(!p){ $('#detail-inner').innerHTML = `<div class="empty">That piece is no longer listed.</div>`; return; }
  const was = p.compareAtUSD ? `<span class="was">${money(p.compareAtUSD)}</span>` : '';
  const related = PRODUCTS.filter(x=>x.department===p.department && x.id!==p.id).slice(0,3);
  $('#detail-inner').innerHTML = `
    <p class="crumbs"><a href="#home">Home</a> · <a href="#shop">Shop</a> · ${p.department} · ${p.subcategory}</p>
    <div class="detail">
      <div>${thumbHTML(p,true)}
        <div class="notice">Sample listing for design review. Final availability, landed price and shipping are confirmed by our team before any payment is taken.</div>
      </div>
      <div>
        <span class="eyebrow">${p.department} · ${p.subcategory}</span>
        <h2 style="margin:10px 0 6px;font-size:34px;font-weight:normal;line-height:1.15">${p.title}</h2>
        <p style="color:var(--muted);margin:0 0 6px">${p.maker} · ${p.era} · ${p.condition}</p>
        <div class="price" style="font-size:26px">${was}${money(p.priceUSD)}</div>
        <p style="margin-top:14px">${p.description}</p>
        <div class="qty">
          <label for="qty">Quantity</label>
          <input type="number" id="qty" value="1" min="1" max="9">
          <button class="btn dark" id="detail-add">Add to bag</button>
          <a class="btn alt" href="#contact">Ask for more info</a>
        </div>
        <p style="font-family:var(--sans);font-size:13px;color:var(--muted)">Lead time: ${p.leadTimeDays}<br>Returns: ${p.returnsDays} days from delivery, subject to our returns policy.</p>
        <div class="assurance">
          <div><h5>Shipping</h5><p>Insured worldwide delivery; white-glove available on request.</p></div>
          <div><h5>Returns</h5><p>${p.returnsDays}-day returns on eligible pieces.</p></div>
          <div><h5>Made to order</h5><p>Finishes &amp; dimensions confirmed by our team before production.</p></div>
          <div><h5>Reference</h5><p>${p.id}</p></div>
        </div>
        <div class="spec"><dl>
          <dt>Materials</dt><dd>${p.materials}</dd>
          <dt>Dimensions</dt><dd>${p.dimensions}</dd>
          <dt>Finish</dt><dd>${p.finish}</dd>
          <dt>Lead time</dt><dd>${p.leadTimeDays}</dd>
          <dt>Reference</dt><dd>${p.id}</dd>
        </dl></div>
      </div>
    </div>
    <h2 style="margin-top:48px">More ${p.department.toLowerCase()}</h2>
    <div class="grid" style="margin-top:18px">${related.map(cardHTML).join('')}</div>`;
  $('#detail-add').addEventListener('click',()=>{
    addToCart(p.id, Math.max(1, Number($('#qty').value||1)));
  });
  $$('#detail-inner [data-add]').forEach(b=>b.addEventListener('click',()=>addToCart(b.dataset.add)));
}

function renderCart(){
  const items = cartItems();
  const wrap = $('#cart-wrap');
  if(!items.length){
    wrap.innerHTML = `<div class="empty">Your cart is empty.<br><br><a class="btn dark" href="#shop">Browse the catalogue</a></div>`;
    $('#summary-box').style.display='none'; return;
  }
  $('#summary-box').style.display='';
  wrap.innerHTML = `<table class="cart-table"><thead><tr><th>Piece</th><th>Unit price</th><th>Qty</th><th>Line total</th><th></th></tr></thead>
    <tbody>${items.map(({p,qty})=>`<tr>
      <td><strong>${p.title}</strong><br><span style="color:var(--muted);font-size:13px">${p.maker} · ${p.id}</span></td>
      <td>${money(p.priceUSD)}</td>
      <td><input type="number" min="1" max="9" value="${qty}" data-qty="${p.id}" style="width:62px;padding:9px;border:1px solid var(--line);font:inherit"></td>
      <td>${money(p.priceUSD*qty)}</td>
      <td><button class="btn alt" data-remove="${p.id}" style="padding:9px 14px">Remove</button></td>
    </tr>`).join('')}</tbody></table>`;
  $$('#cart-wrap [data-qty]').forEach(inp=>inp.addEventListener('change',()=>{
    const v = Math.max(1, Math.min(9, Number(inp.value||1)));
    cart[inp.dataset.qty] = v; saveCart(); renderCart();
  }));
  $$('#cart-wrap [data-remove]').forEach(b=>b.addEventListener('click',()=>{
    delete cart[b.dataset.remove]; saveCart(); renderCart(); toast('Removed from cart.');
  }));
  const total = cartTotal();
  $('#sum-subtotal').textContent = money(total);
  $('#sum-shipping').textContent = 'Confirmed at order review';
  $('#sum-total').textContent = money(total) + ' + shipping';
}

function submitOrder(ev){
  ev.preventDefault();
  const items = cartItems();
  if(!items.length){ toast('Your cart is empty.'); return; }
  const f = new FormData(ev.target);
  const order = {
    ref: 'ZH-' + Date.now().toString(36).toUpperCase(),
    name: f.get('name'), email: f.get('email'), country: f.get('country'),
    address: f.get('address'), notes: f.get('notes') || '',
    items: items.map(({p,qty})=>({id:p.id, title:p.title, qty, priceUSD:p.priceUSD})),
    totalUSD: cartTotal(), placedAt: new Date().toISOString(), status: 'Received — awaiting availability & shipping confirmation'
  };
  const orders = JSON.parse(localStorage.getItem('zh_orders') || '[]');
  orders.push(order); localStorage.setItem('zh_orders', JSON.stringify(orders));
  cart = {}; saveCart();
  location.hash = '#confirmation/' + order.ref;
}

function renderConfirmation(ref){
  const orders = JSON.parse(localStorage.getItem('zh_orders') || '[]');
  const o = orders.find(x=>x.ref===ref);
  $('#confirmation-inner').innerHTML = o ? `
    <div class="empty" style="text-align:left">
      <h2 style="margin-top:0">Thank you, ${o.name.split(' ')[0]}.</h2>
      <p>Your order request <strong>${o.ref}</strong> has been received. Our team will confirm availability, final landed price and shipping for each piece, then send you a secure payment link. Nothing has been charged.</p>
      <p><strong>${o.items.length} piece(s) · ${money(o.totalUSD)} before shipping</strong></p>
      <ul>${o.items.map(i=>`<li>${i.title} × ${i.qty} — ${money(i.priceUSD*i.qty)}</li>`).join('')}</ul>
      <p style="color:var(--muted)">Status: ${o.status}</p>
      <a class="btn dark" href="#shop">Continue browsing</a>
    </div>` : `<div class="empty">We could not find that order reference on this device.</div>`;
}

function markNav(){
  const h = location.hash || '#home';
  $$('.nav nav a').forEach(a=>{
    const target = a.getAttribute('href');
    const active = (target==='#shop' && (h.startsWith('#shop')||h.startsWith('#product'))) ||
                   (target==='#home' && h==='#home') ||
                   (target==='#cart' && h.startsWith('#cart')) ||
                   (target==='#contact' && h.startsWith('#contact'));
    a.classList.toggle('active', !!active);
  });
}

function route(){
  const h = location.hash || '#home';
  ['home','shop','detail','cart','checkout','confirmation','contact'].forEach(v=>{
    const el = $('#view-'+v); if(el) el.style.display='none';
  });
  if(h.startsWith('#product/')){ $('#view-detail').style.display=''; renderDetail(decodeURIComponent(h.slice(9))); }
  else if(h.startsWith('#shop')){ $('#view-shop').style.display=''; renderShop(); }
  else if(h.startsWith('#cart')){ $('#view-cart').style.display=''; renderCart(); }
  else if(h.startsWith('#checkout')){ $('#view-checkout').style.display=''; renderCart(); }
  else if(h.startsWith('#confirmation/')){ $('#view-confirmation').style.display=''; renderConfirmation(decodeURIComponent(h.slice(14))); }
  else if(h.startsWith('#contact')){ $('#view-contact').style.display=''; }
  else { $('#view-home').style.display=''; }
  markNav();
  window.scrollTo({top:0});
}

async function init(){
  await loadCatalogue();
  // Wire filters
  const eras = [...new Set(PRODUCTS.map(p=>p.era))].sort();
  const eraSel = $('#f-era');
  if(eraSel) eraSel.innerHTML = `<option value="All">All eras</option>` + eras.map(e=>`<option>${e}</option>`).join('');
  fillSubcategories();
  ['q','f-dept','f-sub','f-era','f-max','f-sort'].forEach(id=>{
    const el = document.getElementById(id);
    if(el) el.addEventListener('input',()=>{ fillSubcategories(); renderShop(); });
    if(el) el.addEventListener('change',()=>{ fillSubcategories(); renderShop(); });
  });
  const ready = $('#f-ready'); if(ready) ready.addEventListener('change', renderShop);
  const clear = $('#clear-filters');
  if(clear) clear.addEventListener('click',()=>{
    activeDept='All';
    ['q','f-max'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
    const d=$('#f-dept'); if(d) d.value='All';
    const r=$('#f-ready'); if(r) r.checked=false;
    fillSubcategories(); renderShop(); markNav();
  });
  const orderForm = $('#order-form'); if(orderForm) orderForm.addEventListener('submit', submitOrder);
  const nl = $('#newsletter-form');
  if(nl) nl.addEventListener('submit', e=>{ e.preventDefault(); toast('Thank you — you are on the list. We will be in touch shortly.'); nl.reset(); });
  renderFeatured(); renderCartCount(); route();
  window.addEventListener('hashchange', route);
}
document.addEventListener('DOMContentLoaded', init);
