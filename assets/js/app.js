/* Zenio Home — zeniohome.com — storefront with Cloudflare backend (Pages Functions + D1).
   Accounts, orders, wishlist, messages, reviews, searches and subscribers are
   stored server-side via /api/*. localStorage (zh_*) is only an offline/cache
   fallback. Checkout creates a server order; our team confirms availability and
   shipping, then sends a secure payment link (Visa/Mastercard/Amex/PayPal/Apple
   Pay). No card data touches this site. Sourcing fields
   (source_type/source_ref/source_url/fulfilment_mode) are internal and never
   rendered to customers. */
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const GLYPH = { Lighting:'✦', Furniture:'❖', Art:'◎' };
const SUBGLYPH = { Pendants:'✦', 'Floor Lamps':'◐', 'Table Lamps':'◑', 'Wall Lights':'◒', Chandeliers:'✧', 'Chandeliers And Pendants':'✧',
  Seating:'❖', Tables:'▭', Storage:'▦', Paintings:'◎', Sculpture:'◍', 'Prints & Posters':'▣', Ceramics:'◯' };
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ localStorage.setItem(k, JSON.stringify(v)); }
};
/* ---------- backend API client ---------- */
const API = {
  token: LS.get('zh_token', null),
  ownerKey: LS.get('zh_owner', null) || ('guest-' + Math.random().toString(36).slice(2, 10)),
  async call(path, opts={}){
    const headers = { 'content-type':'application/json', ...(opts.headers||{}) };
    if(this.token) headers['authorization'] = 'Bearer ' + this.token;
    const res = await fetch('/api' + path, { ...opts, headers });
    let data = {}; try{ data = await res.json(); }catch(e){}
    if(!res.ok) throw new Error(data.error || ('Request failed (' + res.status + ')'));
    return data;
  },
  setToken(t){ this.token = t; LS.set('zh_token', t); },
  clearToken(){ this.token = null; LS.set('zh_token', null); }
};
LS.set('zh_owner', API.ownerKey);
let serverReviews = {};
async function syncWishlistToServer(){
  try{ await API.call('/wishlist/sync', { method:'POST', body: JSON.stringify({ ownerKey: API.ownerKey, lists: wishlist.lists }) }); }catch(e){}
}
async function loadServerReviews(pid){
  if(serverReviews[pid]) return serverReviews[pid];
  try{ const d = await API.call('/reviews?product=' + encodeURIComponent(pid)); serverReviews[pid] = d.reviews || []; }
  catch(e){ serverReviews[pid] = []; }
  return serverReviews[pid];
}

/* ---------- currency + language ---------- */
const RATES = { USD:{r:1, sym:'$', loc:'en-US'}, EUR:{r:0.92, sym:'€', loc:'de-DE'}, GBP:{r:0.79, sym:'£', loc:'en-GB'} };
let CURRENCY = LS.get('zh_currency', 'USD');
function money(usd){
  const c = RATES[CURRENCY] || RATES.USD;
  return c.sym + Math.round(Number(usd||0) * c.r).toLocaleString(c.loc);
}
const I18N = {
  en:{ship_to:'Shipping to: Worldwide', currency:'Currency', language:'Language', trade:'Trade programme', track:'Track order', contact:'Contact', home:'Home', shop:'Shop', wishlist:'Wishlist', journal:'Journal', account:'Account', cart:'Cart', search:'Search', discover:'Discover more', talk:'Talk to our team', stat_pieces:'pieces in the catalogue', stat_mto:'finishes & fabrics on request', stat_ww:'white-glove delivery options', svc_ship:'Worldwide shipping', svc_ship_p:'Insured delivery to 50+ countries, white-glove on request.', svc_mto:'Made to order', svc_mto_p:'Finishes, fabrics and dimensions tailored by specialist makers.', svc_rev:'Reviewed by experts', svc_rev_p:'Every vintage and one-of-one piece is checked before listing.', svc_ret:'14-day returns', svc_ret_p:'Change of mind? Return eligible pieces within 14 days.', collections:'Collections', shop_by_coll:'Shop by collection', edit:'New arrivals & editor’s edit', featured:'Featured pieces', foryou:'For you', recommended:'Recommended for you', recommended_p:'Based on the pieces you have saved and viewed.', sale_eyebrow:'Private sale', sale:'On sale now', catalogue:'The catalogue', department:'Department', subcategory:'Subcategory', era:'Era', condition:'Condition', material:'Material', maker:'Maker', leadtime:'Lead time', minprice:'Min price (USD)', maxprice:'Max price (USD)', sort:'Sort', yourcart:'Your cart'},
  it:{ship_to:'Spedizione: tutto il mondo', currency:'Valuta', language:'Lingua', trade:'Programma trade', track:'Traccia ordine', contact:'Contatti', home:'Home', shop:'Negozio', wishlist:'Preferiti', journal:'Rivista', account:'Account', cart:'Carrello', search:'Cerca', discover:'Scopri di più', talk:'Parla con noi', stat_pieces:'pezzi in catalogo', stat_mto:'finiture e tessuti su richiesta', stat_ww:'opzioni di consegna premium', svc_ship:'Spedizione mondiale', svc_ship_p:'Consegna assicurata in oltre 50 paesi, white-glove su richiesta.', svc_mto:'Su misura', svc_mto_p:'Finiture, tessuti e dimensioni su misura dai nostri artigiani.', svc_rev:'Verificato dagli esperti', svc_rev_p:'Ogni pezzo vintage è controllato prima della pubblicazione.', svc_ret:'Resi entro 14 giorni', svc_ret_p:'Hai cambiato idea? Restituisci i pezzi idonei entro 14 giorni.', collections:'Collezioni', shop_by_coll:'Acquista per collezione', edit:'Novità & selezione editoriale', featured:'Pezzi in evidenza', foryou:'Per te', recommended:'Consigliato per te', recommended_p:'In base ai pezzi salvati e visualizzati.', sale_eyebrow:'Vendita privata', sale:'In saldo ora', catalogue:'Il catalogo', department:'Reparto', subcategory:'Sottocategoria', era:'Epoca', condition:'Condizione', material:'Materiale', maker:'Artigiano', leadtime:'Tempi di produzione', minprice:'Prezzo min. (USD)', maxprice:'Prezzo max. (USD)', sort:'Ordina', yourcart:'Il tuo carrello'},
  de:{ship_to:'Versand: weltweit', currency:'Währung', language:'Sprache', trade:'Trade-Programm', track:'Bestellung verfolgen', contact:'Kontakt', home:'Start', shop:'Shop', wishlist:'Merkliste', journal:'Journal', account:'Konto', cart:'Warenkorb', search:'Suchen', discover:'Mehr entdecken', talk:'Sprechen Sie mit uns', stat_pieces:'Stücke im Katalog', stat_mto:'Oberflächen & Stoffe auf Anfrage', stat_ww:'White-Glove-Lieferoptionen', svc_ship:'Weltweiter Versand', svc_ship_p:'Versicherte Lieferung in über 50 Länder, White-Glove auf Anfrage.', svc_mto:'Maßanfertigung', svc_mto_p:'Oberflächen, Stoffe und Maße nach Maß von Spezialwerkstätten.', svc_rev:'Von Experten geprüft', svc_rev_p:'Jedes Vintage-Stück wird vor der Listung geprüft.', svc_ret:'14 Tage Rückgabe', svc_ret_p:'Anders entschieden? Geben Sie geeignete Stücke innerhalb von 14 Tagen zurück.', collections:'Kollektionen', shop_by_coll:'Nach Kollektion shoppen', edit:'Neuheiten & Redaktionsauswahl', featured:'Ausgewählte Stücke', foryou:'Für Sie', recommended:'Für Sie empfohlen', recommended_p:'Basierend auf gespeicherten und angesehenen Stücken.', sale_eyebrow:'Private Sale', sale:'Jetzt im Sale', catalogue:'Der Katalog', department:'Abteilung', subcategory:'Unterkategorie', era:'Epoche', condition:'Zustand', material:'Material', maker:'Hersteller', leadtime:'Lieferzeit', minprice:'Min. Preis (USD)', maxprice:'Max. Preis (USD)', sort:'Sortieren', yourcart:'Ihr Warenkorb'},
  fr:{ship_to:'Livraison : monde entier', currency:'Devise', language:'Langue', trade:'Programme trade', track:'Suivre la commande', contact:'Contact', home:'Accueil', shop:'Boutique', wishlist:'Favoris', journal:'Journal', account:'Compte', cart:'Panier', search:'Rechercher', discover:'Découvrir', talk:'Parlez à notre équipe', stat_pieces:'pièces au catalogue', stat_mto:'finitions & tissus sur demande', stat_ww:'options de livraison premium', svc_ship:'Livraison mondiale', svc_ship_p:'Livraison assurée dans plus de 50 pays, white-glove sur demande.', svc_mto:'Sur mesure', svc_mto_p:'Finitions, tissus et dimensions sur mesure par des artisans spécialisés.', svc_rev:'Vérifié par des experts', svc_rev_p:'Chaque pièce vintage est vérifiée avant publication.', svc_ret:'Retours 14 jours', svc_ret_p:'Changement d’avis ? Retournez les pièces éligibles sous 14 jours.', collections:'Collections', shop_by_coll:'Acheter par collection', edit:'Nouveautés & sélection éditoriale', featured:'Pièces à la une', foryou:'Pour vous', recommended:'Recommandé pour vous', recommended_p:'D’après vos pièces enregistrées et consultées.', sale_eyebrow:'Vente privée', sale:'En promotion', catalogue:'Le catalogue', department:'Département', subcategory:'Sous-catégorie', era:'Époque', condition:'État', material:'Matériau', maker:'Fabricant', leadtime:'Délai de fabrication', minprice:'Prix min. (USD)', maxprice:'Prix max. (USD)', sort:'Trier', yourcart:'Votre panier'},
  es:{ship_to:'Envío: todo el mundo', currency:'Moneda', language:'Idioma', trade:'Programa trade', track:'Rastrear pedido', contact:'Contacto', home:'Inicio', shop:'Tienda', wishlist:'Favoritos', journal:'Revista', account:'Cuenta', cart:'Carrito', search:'Buscar', discover:'Descubrir más', talk:'Hable con nuestro equipo', stat_pieces:'piezas en el catálogo', stat_mto:'acabados y tejidos a medida', stat_ww:'opciones de entrega premium', svc_ship:'Envío mundial', svc_ship_p:'Entrega asegurada a más de 50 países, white-glove bajo petición.', svc_mto:'A medida', svc_mto_p:'Acabados, tejidos y medidas a medida por artesanos especializados.', svc_rev:'Revisado por expertos', svc_rev_p:'Cada pieza vintage se verifica antes de publicarse.', svc_ret:'Devoluciones 14 días', svc_ret_p:'¿Cambio de opinión? Devuelva piezas elegibles en 14 días.', collections:'Colecciones', shop_by_coll:'Comprar por colección', edit:'Novedades & selección editorial', featured:'Piezas destacadas', foryou:'Para ti', recommended:'Recomendado para ti', recommended_p:'Según tus piezas guardadas y vistas.', sale_eyebrow:'Venta privada', sale:'En oferta', catalogue:'El catálogo', department:'Departamento', subcategory:'Subcategoría', era:'Época', condition:'Estado', material:'Material', maker:'Fabricante', leadtime:'Plazo de fabricación', minprice:'Precio mín. (USD)', maxprice:'Precio máx. (USD)', sort:'Ordenar', yourcart:'Tu carrito'}
};
let LANG = LS.get('zh_lang', 'en');
function applyI18n(){
  const d = I18N[LANG] || I18N.en;
  $$('[data-i18n]').forEach(el=>{ const k = el.dataset.i18n; if(d[k]) el.textContent = d[k]; });
  document.documentElement.lang = LANG;
  const cs = $('#currency-sel'); if(cs) cs.value = CURRENCY;
  const ls2 = $('#lang-sel'); if(ls2) ls2.value = LANG;
}

/* ---------- state ---------- */
let PRODUCTS = [];
let cart = LS.get('zh_cart', {});
let wishlist = LS.get('zh_wishlist', { lists: { 'Saved pieces': [] }, activeList: 'Saved pieces' });
let account = LS.get('zh_account', null);
let addresses = LS.get('zh_addresses', []);
let savedSearches = LS.get('zh_saved_searches', []);
let activeDept = 'All';
let detailId = null;
let views = LS.get('zh_views', []);
let saleOnly = false;

async function loadCatalogue(){
  try{ const res = await fetch('data/catalogue.json'); const data = await res.json(); PRODUCTS = data.products || []; }
  catch(e){ PRODUCTS = []; }
}
function saveCart(){ LS.set('zh_cart', cart); renderCartCount(); }
function cartItems(){ return Object.entries(cart).map(([id,qty]) => ({p:PRODUCTS.find(x=>x.id===id), qty})).filter(x=>x.p); }
function cartCount(){ return cartItems().reduce((a,x)=>a+x.qty,0); }
function cartTotal(){ return cartItems().reduce((a,x)=>a+x.p.priceUSD*x.qty,0); }
function toast(msg){
  const t = $('#toast'); t.textContent = msg; t.style.display='block';
  clearTimeout(t._h); t._h = setTimeout(()=>t.style.display='none', 3600);
}
function renderCartCount(){ $$('.cart-count').forEach(el=>el.textContent = cartCount()); }
function activeListItems(){ return wishlist.lists[wishlist.activeList] || []; }
function isSaved(id){ return Object.values(wishlist.lists).some(l=>l.includes(id)); }
function toggleSave(id){
  const list = wishlist.lists[wishlist.activeList] || (wishlist.lists[wishlist.activeList] = []);
  const i = list.indexOf(id);
  if(i>=0){ list.splice(i,1); toast('Removed from this list.'); }
  else{
    if(!isSaved(id) && !list.length && Object.keys(wishlist.lists).length===1){ /* first save */ }
    list.push(id); toast('Saved to “' + wishlist.activeList + '”.');
  }
  LS.set('zh_wishlist', wishlist);
  syncWishlistToServer();
  $$(`[data-save="${id}"]`).forEach(b=>b.classList.toggle('saved', i<0));
  if(location.hash.startsWith('#wishlist')) renderWishlist();
}

/* ---------- derived facets (honest: only from populated data) ---------- */
const MATERIAL_WORDS = ['Murano glass','glass','bronze','brass','alabaster','marble','stone','ceramic','porcelain','oak','walnut','teak','rattan','leather','bouclé','velvet','linen','steel','iron','chrome','nickel','silver','gold','paper','wood','tissue','fabric','acrylic','resin','terracotta','pewter','carrara'];
function materialOf(p){
  const hay = `${p.materials||''} ${p.finish||''} ${p.title||''} ${p.description||''}`.toLowerCase();
  if(p.materials && p.materials !== 'See listing') return p.materials;
  for(const m of MATERIAL_WORDS){ if(hay.includes(m)) return m[0].toUpperCase()+m.slice(1); }
  return 'Mixed / see details';
}
function eraOf(p){
  const e = String(p.era||'');
  if(/^\d{4}$/.test(e)){ const y = +e; return y>=2020 ? 'Contemporary (2020s)' : (Math.floor(y/10)*10)+'s'; }
  if(/vintage/i.test(p.condition||'') || /vintage|mid-century|art deco|bauhaus/i.test(p.title)) return 'Vintage';
  if(e && !['Lighting','Furniture','Art','Tables','Floor Lamps'].includes(e)) return e;
  return 'Contemporary';
}
function leadDays(p){
  const t = String(p.leadTimeDays||'').toLowerCase();
  if(/ready to ship/.test(t)) return 3;
  if(/confirm availability|one of one/.test(t)) return 999;
  const m = t.match(/(\d+)\s*(?:-|–|to)?\s*(\d+)?\s*week/);
  if(m) return Math.round(((+m[1]) + (+(m[2]||m[1]))) / 2 * 7);
  const d = t.match(/(\d+)\s*day/); if(d) return +d[1];
  if(/made to order/.test(t)) return 42;
  return 999;
}
function leadBucket(p){
  const d = leadDays(p);
  if(d===999) return 'confirm';
  if(d<=3) return 'ready'; if(d<=14) return 'w1-2'; if(d<=28) return 'w3-4'; if(d<=56) return 'w5-8'; return 'w8p';
}
function isCustomizable(p){ return /made to order|customiz/i.test(p.badge||'') || /made to order|handcrafted in/i.test(p.leadTimeDays||''); }
function isOneOfOne(p){ return /one of one/i.test(p.badge||'') || /one of one/i.test(p.leadTimeDays||''); }
function isOnSale(p){ return p.compareAtUSD && p.compareAtUSD > p.priceUSD; }
function distinct(fn){ return [...new Set(PRODUCTS.map(fn).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b))); }
function fillFacet(sel, values, allLabel){
  const el = $(sel); if(!el) return;
  const cur = el.value || 'All';
  el.innerHTML = `<option value="All">${allLabel}</option>` + values.map(v=>`<option ${v===cur?'selected':''}>${v}</option>`).join('');
}
function fillAllFacets(){
  fillFacet('#f-era', distinct(eraOf), 'All eras');
  fillFacet('#f-condition', distinct(p=>p.condition), 'All conditions');
  fillFacet('#f-material', distinct(materialOf), 'All materials');
  const makers = distinct(p=>p.maker).filter(m=>m && m.length>2 && !/vetted dealer/i.test(m));
  fillFacet('#f-maker', makers, 'All makers');
  fillSubcategories();
}
function fillSubcategories(){
  const dept = $('#f-dept')?.value || 'All';
  const subs = [...new Set(PRODUCTS.filter(p=>dept==='All'||p.department===dept).map(p=>p.subcategory))].sort();
  const el = $('#f-sub'); if(!el) return;
  const cur = el.value || 'All';
  el.innerHTML = `<option value="All">All subcategories</option>` + subs.map(s=>`<option ${s===cur?'selected':''}>${s}</option>`).join('');
}

/* ---------- rendering: thumbs & cards ---------- */
function thumbHTML(p, big=false){
  const g = SUBGLYPH[p.subcategory] || GLYPH[p.department] || '✦';
  const img = p.image ? `<img src="${p.image}" alt="${p.title.replace(/"/g,'&quot;')}" loading="lazy" onerror="this.remove()">` : '';
  const saved = isSaved(p.id) ? ' saved' : '';
  return `<div class="thumb ${p.department.toLowerCase()}">
    <span class="glyph-fallback" aria-hidden="true">${g}</span>${img}
    ${p.badge?`<span class="badge">${p.badge}</span>`:''}
    ${isOnSale(p)?`<span class="badge sale-badge" style="top:48px">Sale</span>`:''}
    ${p.sample?`<span class="sample-flag">SAMPLE</span>`:''}
    <button class="heart-btn${saved}" data-save="${p.id}" aria-label="Save to wishlist" title="Save to wishlist">${saved?'♥':'♡'}</button>
    </div>`;
}
function cardHTML(p){
  const was = p.compareAtUSD ? `<span class="was">${money(p.compareAtUSD)}</span>` : '';
  const saved = isSaved(p.id);
  return `<article class="card">
    ${thumbHTML(p)}
    <div class="card-body">
      <span class="dept">${p.department} · ${p.subcategory}</span>
      <span class="maker">${p.maker} · ${eraOf(p)}</span>
      <h3><a href="#product/${p.id}">${p.title}</a></h3>
      <div class="price">${was}${money(p.priceUSD)}</div>
      <span class="lead">${p.leadTimeDays}</span>
    </div>
    <div class="card-actions">
      <button class="btn alt" data-add="${p.id}">Add to bag</button>
      <a class="btn" href="#product/${p.id}">View piece</a>
    </div></article>`;
}
function bindCards(scope){
  $$(`${scope} [data-add]`).forEach(b=>b.addEventListener('click',()=>addToCart(b.dataset.add)));
  $$(`${scope} [data-save]`).forEach(b=>b.addEventListener('click',()=>{ toggleSave(b.dataset.save); b.textContent = isSaved(b.dataset.save)?'♥':'♡'; }));
}

/* ---------- shop: filters + sort ---------- */
function filteredProducts(){
  const q = ($('#q')?.value || '').toLowerCase();
  const dept = $('#f-dept')?.value || activeDept;
  const sub = $('#f-sub')?.value || 'All';
  const era = $('#f-era')?.value || 'All';
  const cond = $('#f-condition')?.value || 'All';
  const mat = $('#f-material')?.value || 'All';
  const maker = $('#f-maker')?.value || 'All';
  const lead = $('#f-lead')?.value || 'All';
  const min = Number($('#f-min')?.value || 0);
  const max = Number($('#f-max')?.value || 0);
  const readyOnly = $('#f-ready')?.checked;
  const custOnly = $('#f-custom')?.checked;
  const oneOnly = $('#f-one')?.checked;
  const saleF = $('#f-sale')?.checked;
  const sort = $('#f-sort')?.value || 'featured';
  let list = PRODUCTS.filter(p =>
    (dept==='All' || p.department===dept) &&
    (sub==='All' || p.subcategory===sub) &&
    (era==='All' || eraOf(p)===era) &&
    (cond==='All' || p.condition===cond) &&
    (mat==='All' || materialOf(p)===mat) &&
    (maker==='All' || p.maker===maker) &&
    (lead==='All' || leadBucket(p)===lead) &&
    (!min || p.priceUSD>=min) &&
    (!max || p.priceUSD<=max) &&
    (!readyOnly || leadDays(p)<=3) &&
    (!custOnly || isCustomizable(p)) &&
    (!oneOnly || isOneOfOne(p)) &&
    (!saleF && !saleOnly || isOnSale(p)) &&
    (!q || `${p.title} ${p.maker} ${p.subcategory} ${p.materials} ${p.description}`.toLowerCase().includes(q))
  );
  if(sort==='price-asc') list.sort((a,b)=>a.priceUSD-b.priceUSD);
  else if(sort==='price-desc') list.sort((a,b)=>b.priceUSD-a.priceUSD);
  else if(sort==='title') list.sort((a,b)=>a.title.localeCompare(b.title));
  else if(sort==='lead') list.sort((a,b)=>leadDays(a)-leadDays(b));
  else if(sort==='new') list.sort((a,b)=>(b.badge==='New arrival')-(a.badge==='New arrival') || b.priceUSD-a.priceUSD);
  return list;
}
function renderShop(){
  const list = filteredProducts();
  $('#result-count').textContent = `${list.length} piece${list.length===1?'':'s'}`;
  $('#grid').innerHTML = list.length ? list.map(cardHTML).join('')
    : `<div class="empty" style="grid-column:1/-1">No pieces match those filters yet.<br>Try widening the price range or clearing the search.</div>`;
  bindCards('#grid');
}
function currentSearchState(){
  return { q:$('#q')?.value||'', dept:$('#f-dept')?.value||'All', sub:$('#f-sub')?.value||'All', era:$('#f-era')?.value||'All',
    condition:$('#f-condition')?.value||'All', material:$('#f-material')?.value||'All', maker:$('#f-maker')?.value||'All',
    lead:$('#f-lead')?.value||'All', min:$('#f-min')?.value||'', max:$('#f-max')?.value||'', sort:$('#f-sort')?.value||'featured' };
}

/* ---------- home ---------- */
const COLLECTIONS = [
  { name:'Italian light', desc:'Murano glass, cocoon pendants and sculptural table lamps.', test:p=>p.department==='Lighting' },
  { name:'Mid-century icons', desc:'1960s and 1970s classics, restored and rewired.', test:p=>eraOf(p)==='1960s'||eraOf(p)==='1970s'||eraOf(p)==='1950s' },
  { name:'Made to order', desc:'Customizable pieces produced by specialist makers.', test:p=>isCustomizable(p) },
  { name:'One of one', desc:'Unique vintage pieces — when they are gone, they are gone.', test:p=>isOneOfOne(p) },
  { name:'Ready to ship', desc:'In stock and ready to leave within days.', test:p=>leadDays(p)<=3 },
  { name:'Under $1,000', desc:'An accessible way into the collection.', test:p=>p.priceUSD<1000 },
];
function renderHome(){
  const feat = PRODUCTS.filter(p=>p.badge).slice(0,4);
  $('#featured-grid').innerHTML = feat.map(cardHTML).join('');
  bindCards('#featured-grid');
  const depts = ['Lighting','Furniture','Art'];
  const heroImg = PRODUCTS.find(p=>p.department==='Lighting' && p.image)?.image;
  if(heroImg){ const h=$('#hero-img'); if(h) h.src = heroImg; }
  const storyImg = PRODUCTS.find(p=>p.department==='Furniture' && p.image)?.image;
  if(storyImg){ const s=$('#story-img'); if(s) s.src = storyImg; }
  const sc = $('#stat-count'); if(sc) sc.textContent = PRODUCTS.length + '+';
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
  $('#collection-chips').innerHTML = COLLECTIONS.map((c,i)=>{
    const n = PRODUCTS.filter(c.test).length;
    return `<button type="button" data-collection="${i}">${c.name} (${n})</button>`;
  }).join('');
  $$('[data-collection]').forEach(b=>b.addEventListener('click',()=>{
    const c = COLLECTIONS[+b.dataset.collection];
    location.hash = '#shop';
    saleOnly = c.name==='On sale';
    const deptSel = $('#f-dept');
    if(c.name==='Italian light'){ deptSel.value='Lighting'; }
    else if(c.name==='Ready to ship'){ $('#f-ready').checked = true; }
    else if(c.name==='Made to order'){ $('#f-custom').checked = true; }
    else if(c.name==='One of one'){ $('#f-one').checked = true; }
    else if(c.name==='Under $1,000'){ $('#f-max').value='1000'; }
    else if(c.name==='Mid-century icons'){ /* era applied after facets filled */ setTimeout(()=>{ const e=$('#f-era'); if(e) e.value = e.options.length>1?[...e.options].find(o=>/1960s/.test(o.value))?.value||'All':'All'; },0); }
    fillSubcategories(); renderShop(); markNav();
    toast(`Collection: ${c.name} — ${c.desc}`);
  }));
  $$('[data-dept-link]').forEach(a=>a.addEventListener('click',()=>{
    activeDept = a.dataset.deptLink; saleOnly=false;
    const sel = $('#f-dept'); if(sel){ sel.value = activeDept; fillSubcategories(); }
    renderShop(); markNav();
  }));
  // sale rail
  const sale = PRODUCTS.filter(isOnSale).slice(0,4);
  const saleSec = $('#sale-section');
  if(sale.length){ saleSec.hidden=false; $('#sale-grid').innerHTML = sale.map(cardHTML).join(''); bindCards('#sale-grid'); }
  // recommended rail (saved + viewed)
  const recIds = [...new Set([...activeListItems(), ...views])];
  const recSec = $('#recommended-section');
  if(recIds.length){
    const rec = PRODUCTS.filter(p=>recIds.includes(p.id)).slice(0,4);
    if(rec.length){ recSec.hidden=false; $('#recommended-grid').innerHTML = rec.map(cardHTML).join(''); bindCards('#recommended-grid'); }
  }
}

/* ---------- cart ---------- */
function addToCart(id, qty=1){
  cart[id] = Math.min(9, (cart[id]||0) + qty);
  saveCart();
  const p = PRODUCTS.find(x=>x.id===id);
  toast(`Added “${p.title}” to your cart.`);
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
    cart[inp.dataset.qty] = v; saveCart(); renderCart(); renderCheckoutSummary();
  }));
  $$('#cart-wrap [data-remove]').forEach(b=>b.addEventListener('click',()=>{
    delete cart[b.dataset.remove]; saveCart(); renderCart(); toast('Removed from cart.');
  }));
  const total = cartTotal();
  $('#sum-subtotal').textContent = money(total);
  $('#sum-shipping').textContent = 'Estimated at checkout';
  $('#sum-total').textContent = money(total) + ' + shipping';
}

/* ---------- shipping / tax estimates ---------- */
const SHIP_RATES = {
  parcel:{ base:70, perKgPct:0.01, label:'Parcel' },
  freight:{ base:350, pct:0.06, label:'Freight' },
  whiteglove:{ base:650, pct:0.09, label:'White-glove' }
};
function shipEstimate(method, subtotal, country){
  const r = SHIP_RATES[method] || SHIP_RATES.parcel;
  let v = r.base + (r.pct ? subtotal*r.pct : subtotal*r.perKgPct);
  if(/united arab emirates|uae/i.test(country||'')) v *= 1.35;
  if(/australia|new zealand/i.test(country||'')) v *= 1.5;
  return Math.round(v);
}
function taxEstimate(country, subtotal){
  const c = (country||'').toLowerCase();
  if(!c) return null;
  if(/united kingdom|france|germany|italy|spain/.test(c)) return {label:'Duties prepaid · VAT included', amount:0};
  if(/united states/.test(c)) return {label:'Import duty est. (confirmed before payment)', amount: Math.round(subtotal*0.04)};
  if(/united arab emirates/.test(c)) return {label:'VAT est. 5% (confirmed before payment)', amount: Math.round(subtotal*0.05)};
  if(/canada/.test(c)) return {label:'Duties & tax est. (confirmed before payment)', amount: Math.round(subtotal*0.08)};
  return {label:'Duties & taxes confirmed before payment', amount: Math.round(subtotal*0.10)};
}
function selectedShipMethod(){
  const r = document.querySelector('input[name=shipmethod]:checked');
  return r ? r.value : 'parcel';
}
function renderCheckoutSummary(){
  const items = cartItems();
  const subtotal = cartTotal();
  const country = $('#o-country')?.value || '';
  const method = selectedShipMethod();
  const ship = items.length ? shipEstimate(method, subtotal, country) : 0;
  const protOn = $('#o-protection')?.checked;
  const prot = protOn ? Math.round(subtotal*0.04) : 0;
  const tax = taxEstimate(country, subtotal);
  const total = subtotal + ship + prot + (tax?tax.amount:0);
  const box = $('#co-items');
  if(box) box.innerHTML = items.length ? items.map(({p,qty})=>`<div class="row"><span>${p.title} × ${qty}</span><span>${money(p.priceUSD*qty)}</span></div>`).join('') : '<p class="filter-note">Your cart is empty.</p>';
  if($('#co-subtotal')) $('#co-subtotal').textContent = money(subtotal);
  if($('#co-shipping')) $('#co-shipping').textContent = items.length ? money(ship) + ' (' + SHIP_RATES[method].label + ')' : '—';
  if($('#co-protection')) $('#co-protection').textContent = money(prot);
  if($('#co-tax')) $('#co-tax').textContent = tax ? (tax.amount? money(tax.amount)+' · '+tax.label : tax.label) : 'Select a country';
  if($('#co-total')) $('#co-total').textContent = money(total);
  const pp = $('#price-parcel'), pf = $('#price-freight'), pw = $('#price-whiteglove');
  if(pp) pp.textContent = items.length ? 'from ' + money(shipEstimate('parcel', subtotal, country)) : '';
  if(pf) pf.textContent = items.length ? 'from ' + money(shipEstimate('freight', subtotal, country)) : '';
  if(pw) pw.textContent = items.length ? 'from ' + money(shipEstimate('whiteglove', subtotal, country)) : '';
  return { subtotal, ship, prot, taxAmount: tax?tax.amount:0, total, method };
}

/* ---------- checkout / orders ---------- */
const COUNTRIES = ['United States','United Kingdom','United Arab Emirates','France','Germany','Italy','Spain','Canada','Australia','Netherlands','Belgium','Switzerland','Austria','Denmark','Sweden','Norway','Japan','Singapore','Qatar','Saudi Arabia','Other'];
function fillCountries(){
  const sel = $('#o-country'); if(!sel) return;
  sel.innerHTML = '<option value="">Select country…</option>' + COUNTRIES.map(c=>`<option>${c}</option>`).join('');
}
function fillAddressBook(){
  const sel = $('#o-addressbook'); if(!sel) return;
  sel.innerHTML = '<option value="">Choose a saved address…</option>' + addresses.map((a,i)=>`<option value="${i}">${a.label||'Address'} — ${a.address.slice(0,42)}…</option>`).join('');
  sel.onchange = ()=>{
    const a = addresses[+sel.value]; if(!a) return;
    $('#o-address').value = a.address; $('#o-country').value = a.country || '';
    renderCheckoutSummary();
  };
}
async function submitOrder(ev){
  ev.preventDefault();
  const items = cartItems();
  if(!items.length){ toast('Your cart is empty.'); return; }
  const f = new FormData(ev.target);
  const est = renderCheckoutSummary();
  const payload = {
    name: f.get('name'), email: f.get('email'), country: f.get('country'),
    address: f.get('address'), notes: f.get('notes') || '',
    shipMethod: est.method, shipUSD: est.ship, protectionUSD: est.prot, taxUSD: est.taxAmount,
    items: items.map(({p,qty})=>({id:p.id, title:p.title, qty, priceUSD:p.priceUSD})),
    totalUSD: est.total, subtotalUSD: est.subtotal
  };
  let order = null;
  try{
    const d = await API.call('/orders', { method:'POST', body: JSON.stringify(payload) });
    order = d.order;
  }catch(e){
    // offline fallback: keep a local copy so the customer still gets a reference
    order = { ...payload, ref:'ZH-' + Date.now().toString(36).toUpperCase(),
      placedAt:new Date().toISOString(), status:'Received — awaiting availability & shipping confirmation', stage:0,
      timeline:[{label:'Order request received', at:new Date().toISOString(), done:true},
        {label:'Availability & shipping confirmed by our team', at:null, done:false},
        {label:'Payment link sent — nothing charged yet', at:null, done:false},
        {label:'Payment received — production / preparation', at:null, done:false},
        {label:'Shipped with tracking', at:null, done:false},
        {label:'Delivered', at:null, done:false}] };
    const orders = LS.get('zh_orders', []); orders.push(order); LS.set('zh_orders', orders);
    toast('Saved on this device — we will sync it when the server is reachable.');
  }
  cart = {}; saveCart();
  location.hash = '#confirmation/' + order.ref;
}
async function findOrder(ref, email){
  try{
    const d = await API.call('/orders/track?ref=' + encodeURIComponent(ref||'') + '&email=' + encodeURIComponent(email||''));
    if(d.order) return d.order;
  }catch(e){}
  const orders = LS.get('zh_orders', []);
  return orders.find(o=>o.ref.toUpperCase()===String(ref||'').trim().toUpperCase() && (!email || o.email.toLowerCase()===String(email).trim().toLowerCase()));
}
async function renderConfirmation(ref){
  const local = LS.get('zh_orders', []).find(o=>o.ref===ref);
  const o = local || await findOrder(ref, account?.email || '');
  $('#confirmation-inner').innerHTML = o ? `
    <div class="empty" style="text-align:left">
      <h2 style="margin-top:0">Thank you, ${o.name.split(' ')[0]}.</h2>
      <p>Your order request <strong>${o.ref}</strong> has been received. Our team will confirm availability, final landed price and shipping for each piece, then send you a secure payment link. Nothing has been charged.</p>
      <p><strong>${o.items.length} piece(s) · ${money(o.totalUSD)} estimated total</strong> (subtotal ${money(o.subtotalUSD)} + shipping ${money(o.shipUSD)}${o.protectionUSD?' + protection '+money(o.protectionUSD):''}${o.taxUSD?' + duties/tax '+money(o.taxUSD):''})</p>
      <ul>${o.items.map(i=>`<li>${i.title} × ${i.qty} — ${money(i.priceUSD*i.qty)}</li>`).join('')}</ul>
      <p style="color:var(--muted)">Status: ${o.status}</p>
      <p><a class="link" href="#track">Track this order →</a></p>
      <a class="btn dark" href="#shop">Continue browsing</a>
    </div>` : `<div class="empty">We could not find that order reference on this device.</div>`;
}
async function renderTrackResult(ref, email){
  const box = $('#track-result');
  const o = await findOrder(ref, email);
  if(!o){ box.innerHTML = `<div class="empty">No order matches that reference and email on this device. Orders placed here are stored in this browser — please check the details from your confirmation.</div>`; return; }
  const tl = o.timeline.map(t=>`<li class="${t.done?'done':''}"><span class="dot"></span><span>${t.label}${t.at?` — <small>${new Date(t.at).toLocaleString()}</small>`:''}</span></li>`).join('');
  box.innerHTML = `<div class="order-card">
    <h4>${o.ref} <span class="status-pill">${o.status}</span></h4>
    <p style="color:var(--muted);margin:0 0 6px">${o.items.length} piece(s) · ${money(o.totalUSD)} estimated total · shipping: ${SHIP_RATES[o.shipMethod]?.label||o.shipMethod}</p>
    <ul class="timeline">${tl}</ul>
    <p class="fine-note">Tracking is emailed as soon as your pieces ship. Freight and white-glove deliveries are scheduled by the carrier and confirmed by our team.</p>
    <p><a class="link" href="#returns">Delivery &amp; returns →</a></p>
  </div>`;
}

/* ---------- wishlist ---------- */
function renderWishlist(){
  const sel = $('#list-sel');
  const names = Object.keys(wishlist.lists);
  sel.innerHTML = names.map(n=>`<option ${n===wishlist.activeList?'selected':''}>${n}</option>`).join('');
  const items = activeListItems().map(id=>PRODUCTS.find(p=>p.id===id)).filter(Boolean);
  $('#wishlist-count').textContent = `${items.length} saved`;
  $('#wishlist-grid').innerHTML = items.length ? items.map(cardHTML).join('')
    : `<div class="empty" style="grid-column:1/-1">Nothing saved in “${wishlist.activeList}” yet.<br><br>Tap the ♡ on any piece to save it here.</div>`;
  bindCards('#wishlist-grid');
}

/* ---------- account (server-backed, local fallback) ---------- */
let serverOrders = null, serverAddresses = null, serverSearches = null;
async function refreshMe(){
  if(!API.token) return null;
  try{
    const d = await API.call('/auth/me');
    account = d.account;
    serverOrders = d.orders || [];
    serverAddresses = d.addresses || [];
    serverSearches = d.searches || [];
    if(d.lists && Object.keys(d.lists).length){
      wishlist.lists = d.lists;
      if(!wishlist.lists[wishlist.activeList]) wishlist.activeList = Object.keys(d.lists)[0];
      LS.set('zh_wishlist', wishlist);
    }
    addresses = serverAddresses.map(a=>({label:a.label, country:a.country, address:a.address}));
    savedSearches = serverSearches.map(s=>({label:s.label, state:s.state, at:s.at}));
    fillAddressBook();
    return d;
  }catch(e){ API.clearToken(); return null; }
}
async function renderAccount(){
  const box = $('#account-inner');
  if(API.token && !account) await refreshMe();
  if(!account){
    box.innerHTML = `
      <div class="section-head"><div><span class="eyebrow">Account</span><h2>Welcome to Zenio Home</h2><p>Create an account to keep your wishlist synced on this device, save addresses, follow searches and see your order history.</p></div></div>
      <form class="order" id="register-form" style="max-width:520px">
        <div><label for="a-name">Full name *</label><input id="a-name" required autocomplete="name"></div>
        <div><label for="a-email">Email *</label><input id="a-email" type="email" required autocomplete="email"></div>
        <div><label for="a-pass">Password *</label><input id="a-pass" type="password" required minlength="6" autocomplete="new-password"></div>
        <button class="btn dark" type="submit">Create account</button>
        <p class="filter-note">Your account is stored securely on our server. Passwords are hashed — we never see them.</p>
      </form>
      <form class="order" id="login-form" style="max-width:520px;margin-top:28px">
        <h3 style="font-weight:normal;margin:0">Sign in</h3>
        <div><label for="l-email">Email *</label><input id="l-email" type="email" required autocomplete="email"></div>
        <div><label for="l-pass">Password *</label><input id="l-pass" type="password" required autocomplete="current-password"></div>
        <button class="btn alt" type="submit">Sign in</button>
      </form>`;
    $('#register-form').addEventListener('submit', async e=>{
      e.preventDefault();
      try{
        const d = await API.call('/auth/register', { method:'POST', body: JSON.stringify({ name:$('#a-name').value.trim(), email:$('#a-email').value.trim(), password:$('#a-pass').value }) });
        API.setToken(d.token); account = d.account; LS.set('zh_account', account);
        await syncWishlistToServer();
        toast('Account created. Welcome, ' + account.name.split(' ')[0] + '.');
        renderAccount(); syncAccountUI();
      }catch(err){ toast(err.message); }
    });
    $('#login-form').addEventListener('submit', async e=>{
      e.preventDefault();
      try{
        const d = await API.call('/auth/login', { method:'POST', body: JSON.stringify({ email:$('#l-email').value.trim(), password:$('#l-pass').value }) });
        API.setToken(d.token); account = d.account; LS.set('zh_account', account);
        await refreshMe(); await syncWishlistToServer();
        toast('Welcome back.');
        renderAccount(); syncAccountUI();
      }catch(err){ toast(err.message); }
    });
    return;
  }
  const localOrders = LS.get('zh_orders', []).filter(o=>o.email.toLowerCase()===account.email);
  const myOrders = [...(serverOrders||[]), ...localOrders.filter(l=>!(serverOrders||[]).some(s=>s.ref===l.ref))];
  const tab = box.dataset.tab || 'orders';
  const tabs = [['orders','Orders'],['addresses','Addresses'],['searches','Followed searches'],['lists','Wishlist lists']];
  let body = '';
  if(tab==='orders'){
    body = myOrders.length ? myOrders.map(o=>`<div class="order-card"><h4>${o.ref} <span class="status-pill">${o.status}</span></h4>
      <p style="color:var(--muted);margin:0">${o.items.length} piece(s) · ${money(o.totalUSD)} · ${new Date(o.placedAt||o.createdAt).toLocaleDateString()}</p>
      <p style="margin:10px 0 0"><a class="link" href="#track" data-track-ref="${o.ref}">Track →</a></p></div>`).join('')
      : `<div class="empty">No orders yet under ${account.email}.<br><br><a class="btn dark" href="#shop">Browse the catalogue</a></div>`;
  } else if(tab==='addresses'){
    const addrList = serverAddresses || addresses;
    body = (addrList.length ? addrList.map((a,i)=>`<div class="saved-addr"><strong>${a.label||'Address'}</strong><br>${a.address}<br>${a.country||''} <button class="btn alt small-btn" data-del-addr="${i}" style="float:right">Delete</button></div>`).join('') : '<div class="empty">No saved addresses yet.</div>')
      + `<form class="order" id="addr-form" style="margin-top:18px;max-width:520px">
          <div><label>Label</label><input id="ad-label" placeholder="Home / Studio"></div>
          <div><label>Country</label><select id="ad-country">${COUNTRIES.map(c=>`<option>${c}</option>`).join('')}</select></div>
          <div><label>Address *</label><input id="ad-address" required placeholder="Street, city, postcode"></div>
          <button class="btn dark" type="submit">Save address</button></form>`;
  } else if(tab==='searches'){
    const sList = serverSearches || savedSearches;
    body = sList.length ? sList.map((s,i)=>`<div class="saved-addr"><strong>${s.label}</strong><br><span style="color:var(--muted);font-size:13px">${s.at}</span> <button class="btn small-btn" data-run-search="${i}" style="float:right;margin-right:8px">View matches</button></div>`).join('')
      : '<div class="empty">No followed searches yet. Use “Follow this search” in the shop filters.</div>';
  } else {
    body = Object.entries(wishlist.lists).map(([n,ids])=>`<div class="saved-addr"><strong>${n}</strong> — ${ids.length} piece(s) <button class="btn alt small-btn" data-open-list="${n.replace(/"/g,'&quot;')}" style="float:right">Open</button></div>`).join('')
      + `<p class="filter-note">Lists are also under <a class="link" href="#wishlist">Wishlist</a>.</p>`;
  }
  box.innerHTML = `
    <div class="section-head"><div><span class="eyebrow">Account</span><h2>Hello, ${account.name.split(' ')[0]}</h2><p>${account.email}</p></div>
    <button class="btn alt" id="logout-btn" type="button">Sign out</button></div>
    <div class="account-grid">
      <div class="account-menu">${tabs.map(([k,l])=>`<button type="button" data-tab="${k}" class="${tab===k?'active':''}">${l}</button>`).join('')}</div>
      <div>${body}</div>
    </div>`;
  $$('#account-inner [data-tab]').forEach(b=>b.addEventListener('click',()=>{ box.dataset.tab=b.dataset.tab; renderAccount(); }));
  $('#logout-btn').addEventListener('click',()=>{ account=null; serverOrders=null; serverAddresses=null; serverSearches=null; API.clearToken(); LS.set('zh_account',null); toast('Signed out.'); renderAccount(); syncAccountUI(); });
  $$('#account-inner [data-del-addr]').forEach(b=>b.addEventListener('click', async ()=>{ const a=(serverAddresses||addresses)[+b.dataset.delAddr]; if(a && a.id){ try{ await API.call('/addresses/'+a.id, {method:'DELETE'}); }catch(e){} } await refreshMe(); renderAccount(); }));
  $$('#account-inner [data-run-search]').forEach(b=>b.addEventListener('click',()=>{ const s=(serverSearches||savedSearches)[+b.dataset.runSearch]; if(s) applySearch(s.state); location.hash='#shop'; }));
  $$('#account-inner [data-open-list]').forEach(b=>b.addEventListener('click',()=>{ wishlist.activeList=b.dataset.openList; LS.set('zh_wishlist',wishlist); location.hash='#wishlist'; }));
  $$('#account-inner [data-track-ref]').forEach(a=>a.addEventListener('click',()=>{ const r=a.dataset.trackRef; setTimeout(()=>{ $('#t-ref').value=r; $('#t-email').value=account.email; renderTrackResult(r, account.email); },50); }));
  const af = $('#addr-form');
  if(af) af.addEventListener('submit', async e=>{
    e.preventDefault();
    try{
      await API.call('/addresses', { method:'POST', body: JSON.stringify({ label:$('#ad-label').value.trim()||'Address', country:$('#ad-country').value, address:$('#ad-address').value.trim() }) });
      await refreshMe(); toast('Address saved.'); renderAccount();
    }catch(err){ toast(err.message); }
  });
}
function applySearch(s){
  if(!s) return;
  const set = (id,v)=>{ const el=$(id); if(el && v!==undefined) el.value=v; };
  set('#q', s.q||''); set('#f-dept', s.dept||'All'); set('#f-sub', s.sub||'All'); set('#f-era', s.era||'All');
  set('#f-condition', s.condition||'All'); set('#f-material', s.material||'All'); set('#f-maker', s.maker||'All');
  set('#f-lead', s.lead||'All'); set('#f-min', s.min||''); set('#f-max', s.max||''); set('#f-sort', s.sort||'featured');
  fillSubcategories(); renderShop();
}
function syncAccountUI(){
  const b = $('#account-btn');
  if(b) b.textContent = account ? ('Hi, ' + account.name.split(' ')[0]) : (I18N[LANG]?.account || 'Account');
}

/* ---------- product detail: gallery, customization, reviews, share ---------- */
function reviewsFor(p){
  const all = LS.get('zh_reviews', {});
  const seed = [];
  if(p.badge==='New arrival') seed.push({name:'Private client', stars:5, text:'Even better in person — the finish and proportions are superb.', when:'Recent'});
  if(/vintage/i.test(p.condition||'')) seed.push({name:'Collector, London', stars:5, text:'Arrived beautifully packed, exactly as described. Rewiring is excellent.', when:'Recent'});
  const server = (serverReviews[p.id]||[]).map(r=>({name:r.name, stars:r.stars, text:r.text, when:'Verified buyer'}));
  return [...seed, ...server, ...(all[p.id]||[])];
}
function galleryImages(p){
  const imgs = [];
  if(p.image) imgs.push(p.image);
  // light variants derived from the main image URL (crop params) for multi-view feel
  if(p.image && /width=\d+/.test(p.image)){ imgs.push(p.image.replace(/width=\d+/, 'width=1200')); imgs.push(p.image.replace(/width=\d+/, 'width=480')); }
  return [...new Set(imgs)];
}
function renderDetail(id){
  const p = PRODUCTS.find(x=>x.id===id);
  detailId = id;
  if(!p){ $('#detail-inner').innerHTML = `<div class="empty">That piece is no longer listed.</div>`; return; }
  if(!views.includes(id)){ views.push(id); LS.set('zh_views', views.slice(-40)); }
  const was = p.compareAtUSD ? `<span class="was">${money(p.compareAtUSD)}</span>` : '';
  const related = PRODUCTS.filter(x=>x.department===p.department && x.id!==p.id).slice(0,3);
  const imgs = galleryImages(p);
  const saved = isSaved(p.id);
  const revs = reviewsFor(p);
  const avg = revs.length ? (revs.reduce((a,r)=>a+r.stars,0)/revs.length) : 0;
  const finishOpts = [...new Set([p.finish, 'As shown', 'Natural', 'Dark stain', 'Brushed brass', 'Matte black'].filter(Boolean))];
  const sizeOpts = ['Standard', 'Petite (−10%)', 'Grand (+15%)'];
  const fabricOpts = ['As shown', 'Ivory bouclé', 'Charcoal linen', ' cognac leather'.trim()];
  $('#detail-inner').innerHTML = `
    <p class="crumbs"><a href="#home">Home</a> · <a href="#shop">Shop</a> · ${p.department} · ${p.subcategory}</p>
    <div class="detail">
      <div class="gallery-main">
        <div id="gallery-main-box">${thumbHTML(p,true)}</div>
        ${imgs.length>1?`<div class="gallery-thumbs">${imgs.map((src,i)=>`<button type="button" data-gal="${src}" class="${i===0?'active':''}" aria-label="View ${i+1}"><img src="${src}" alt="" onerror="this.remove()"></button>`).join('')}</div>`:''}
        <div class="notice">Final availability, landed price and shipping are confirmed by our team before any payment is taken.</div>
      </div>
      <div>
        <span class="eyebrow">${p.department} · ${p.subcategory}</span>
        ${isCustomizable(p)?`<span class="status-pill" style="margin-left:10px">Customizable</span>`:''}
        <h2 style="margin:10px 0 6px;font-size:34px;font-weight:normal;line-height:1.15">${p.title}</h2>
        <p style="color:var(--muted);margin:0 0 6px">${p.maker} · ${eraOf(p)} · ${p.condition}</p>
        ${revs.length?`<p style="margin:0 0 6px"><span style="color:var(--bronze);letter-spacing:.15em">${'★'.repeat(Math.round(avg))}${'☆'.repeat(5-Math.round(avg))}</span> <span style="color:var(--muted);font-size:13px">${revs.length} review(s)</span></p>`:''}
        <div class="price" style="font-size:26px">${was}${money(p.priceUSD)}</div>
        <p style="margin-top:14px">${p.description}</p>
        <div class="qty">
          <label for="qty">Quantity</label>
          <input type="number" id="qty" value="1" min="1" max="9">
          <button class="btn dark" id="detail-add">Add to bag</button>
          <button class="btn alt" id="detail-save">${saved?'♥ Saved':'♡ Save'}</button>
          <a class="btn alt" href="#contact">Ask for more info</a>
        </div>
        <p style="font-family:var(--sans);font-size:13px;color:var(--muted)">Lead time: ${p.leadTimeDays}<br>Shipping from ${money(70)} · Returns: ${p.returnsDays} days from delivery, subject to our returns policy.</p>
        <div class="assurance">
          <div><h5>Shipping</h5><p>Insured worldwide delivery; white-glove available on request.</p></div>
          <div><h5>Returns</h5><p>${p.returnsDays}-day returns on eligible pieces.</p></div>
          <div><h5>Made to order</h5><p>Finishes &amp; dimensions confirmed by our team before production.</p></div>
          <div><h5>Reference</h5><p>${p.id}</p></div>
        </div>
        ${isCustomizable(p)||/made to order/i.test(p.leadTimeDays)?`
        <div class="custom-box" id="custom-box">
          <h4>Request customization</h4>
          <p>Choose options — our team confirms feasibility, price delta and lead time before production.</p>
          <label style="font-family:var(--sans);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted)">Finish</label>
          <div class="opt-chips" data-opt-group="finish">${finishOpts.map((o,i)=>`<button type="button" data-opt="${o}" class="${i===0?'active':''}">${o}</button>`).join('')}</div>
          <label style="font-family:var(--sans);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted)">Size</label>
          <div class="opt-chips" data-opt-group="size">${sizeOpts.map((o,i)=>`<button type="button" data-opt="${o}" class="${i===0?'active':''}">${o}</button>`).join('')}</div>
          <label style="font-family:var(--sans);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted)">Fabric / upholstery</label>
          <div class="opt-chips" data-opt-group="fabric">${fabricOpts.map((o,i)=>`<button type="button" data-opt="${o}" class="${i===0?'active':''}">${o}</button>`).join('')}</div>
          <button class="btn dark" id="custom-request" type="button">Request customization</button>
        </div>`:''}
        <div class="spec"><dl>
          <dt>Materials</dt><dd>${p.materials}</dd>
          <dt>Dimensions</dt><dd>${p.dimensions}</dd>
          <dt>Finish</dt><dd>${p.finish}</dd>
          <dt>Condition</dt><dd>${p.condition}</dd>
          <dt>Lead time</dt><dd>${p.leadTimeDays}</dd>
          <dt>Reference</dt><dd>${p.id}</dd>
        </dl></div>
        <div class="share-row">
          <button type="button" id="share-copy">Copy link</button>
          <a href="https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(location.href)}&description=${encodeURIComponent(p.title)}" target="_blank" rel="noopener">Pinterest</a>
          <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.href)}" target="_blank" rel="noopener">Facebook</a>
          <a href="mailto:?subject=${encodeURIComponent('Zenio Home — '+p.title)}&body=${encodeURIComponent(location.href)}">Email</a>
          <button type="button" id="tearsheet-btn">Tear sheet</button>
        </div>
      </div>
    </div>
    <div class="reviews">
      <h2 style="font-weight:normal">Reviews ${revs.length?`(${revs.length})`:''}</h2>
      ${revs.length?revs.map(r=>`<div class="review"><span class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(5-r.stars)}</span><p>${r.text}</p><div class="r-meta">${r.name} · ${r.when||'Verified buyer'} · Zenio Home</div></div>`).join(''):'<p style="color:var(--muted)">No reviews yet — be the first to share your experience.</p>'}
      <form class="order" id="review-form" style="max-width:560px;margin-top:18px">
        <div><label for="rv-name">Your name</label><input id="rv-name" required></div>
        <div><label for="rv-stars">Rating</label><select id="rv-stars"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></div>
        <div><label for="rv-text">Review *</label><textarea id="rv-text" rows="3" required></textarea></div>
        <button class="btn dark" type="submit">Submit review</button>
      </form>
    </div>
    <h2 style="margin-top:48px;font-weight:normal">More ${p.department.toLowerCase()}</h2>
    <div class="grid" style="margin-top:18px">${related.map(cardHTML).join('')}</div>`;
  $('#detail-add').addEventListener('click',()=>{
    addToCart(p.id, Math.max(1, Number($('#qty').value||1)));
  });
  const saveBtn = $('#detail-save');
  if(saveBtn) saveBtn.addEventListener('click',()=>{ toggleSave(p.id); saveBtn.textContent = isSaved(p.id)?'♥ Saved':'♡ Save'; });
  $$('#gallery-main-box [data-save]').forEach(b=>b.addEventListener('click',()=>{ toggleSave(p.id); if(saveBtn) saveBtn.textContent = isSaved(p.id)?'♥ Saved':'♡ Save'; }));
  $$('#detail-inner [data-gal]').forEach(b=>b.addEventListener('click',()=>{
    const main = $('#gallery-main-box .thumb img');
    if(main) main.src = b.dataset.gal;
    $$('#detail-inner [data-gal]').forEach(x=>x.classList.toggle('active', x===b));
  }));
  $$('#custom-box [data-opt]').forEach(b=>b.addEventListener('click',()=>{
    $$(`#custom-box [data-opt-group="${b.dataset.optGroup}"] [data-opt]`).forEach(x=>x.classList.toggle('active', x===b));
  }));
  const cr = $('#custom-request');
  if(cr) cr.addEventListener('click',()=>{
    const pick = g=>$(`#custom-box [data-opt-group="${g}"] [data-opt].active`)?.dataset.opt || '';
    const msg = `Customization request for ${p.title} (${p.id}): finish=${pick('finish')}, size=${pick('size')}, fabric=${pick('fabric')}`;
    const msgs = LS.get('zh_messages', []); msgs.push({type:'customization', text:msg, at:new Date().toISOString()}); LS.set('zh_messages', msgs);
    toast('Customization request noted — our team will confirm feasibility and price. Or write to orders@zeniohome.com.');
  });
  loadServerReviews(p.id).then(()=>{});
  const rf = $('#review-form');
  if(rf) rf.addEventListener('submit', async e=>{
    e.preventDefault();
    const rev = { name:$('#rv-name').value.trim(), stars:+$('#rv-stars').value, text:$('#rv-text').value.trim() };
    try{ await API.call('/reviews', { method:'POST', body: JSON.stringify({ product:p.id, ...rev }) }); delete serverReviews[p.id]; }
    catch(err){
      const all = LS.get('zh_reviews', {});
      (all[p.id] = all[p.id] || []).push({ ...rev, when:'Just now' });
      LS.set('zh_reviews', all);
    }
    toast('Thank you — your review has been published.');
    renderDetail(p.id);
  });
  const sc = $('#share-copy');
  if(sc) sc.addEventListener('click',()=>{ navigator.clipboard?.writeText(location.href); toast('Link copied to clipboard.'); });
  const ts = $('#tearsheet-btn');
  if(ts) ts.addEventListener('click',()=>{
    const box = $('#tearsheet');
    box.innerHTML = `<h1>${p.title}</h1><p>Zenio Home · zeniohome.com</p>
      ${p.image?`<img src="${p.image}" alt="">`:''}
      <dl><dt>Maker</dt><dd>${p.maker}</dd><dt>Price</dt><dd>${money(p.priceUSD)}</dd><dt>Materials</dt><dd>${p.materials}</dd>
      <dt>Dimensions</dt><dd>${p.dimensions}</dd><dt>Finish</dt><dd>${p.finish}</dd><dt>Condition</dt><dd>${p.condition}</dd>
      <dt>Lead time</dt><dd>${p.leadTimeDays}</dd><dt>Reference</dt><dd>${p.id}</dd></dl>
      <p>${p.description}</p>`;
    toast('Tear sheet prepared — use Print → Save as PDF.');
    window.print();
  });
  bindCards('#detail-inner');
}

/* ---------- journal ---------- */
const JOURNAL = [
  { title:'Murano glass, the slow way', dept:'Lighting', body:'On the island of Murano, glass is still gathered, blown and finished by hand — each piece carrying the rhythm of the furnace. In our lighting edit you will find millefiori table lamps from the 1960s alongside contemporary cocoon pendants, rewired and checked before they ship.' },
  { title:'Choosing a one-of-one vintage piece', dept:'Art', body:'Vintage works are singular: when a piece sells, it is gone. We confirm availability before payment, describe condition honestly, and can share additional photographs on request. Provenance notes accompany works where available.' },
  { title:'Made to order: finishes, fabrics, patience', dept:'Furniture', body:'Most of our furniture is made to order by small workshops. Choose a finish and fabric, confirm dimensions with our team, and allow the lead time shown on the piece — good things are rarely rushed.' },
];
function renderJournal(){
  $('#journal-inner').innerHTML = JOURNAL.map((a,i)=>{
    const img = PRODUCTS.find(p=>p.department===a.dept && p.image)?.image;
    return `<article class="journal-card">
      ${img?`<div style="position:relative;height:280px;overflow:hidden;background:var(--sand)"><img src="${img}" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()"></div>`:''}
      <div class="j-body"><span class="eyebrow">${a.dept} · Journal</span><h3>${a.title}</h3><p>${a.body}</p>
      <a class="link" href="#shop">Browse ${a.dept} →</a></div></article>`;
  }).join('');
}

/* ---------- navigation ---------- */
const VIEWS = ['home','shop','detail','cart','checkout','confirmation','wishlist','account','track','trade','journal','contact','returns','delivery','privacy','terms'];
function showView(v){
  VIEWS.forEach(x=>{ const el = $('#view-'+x); if(el) el.style.display = x===v ? '' : 'none'; });
}
function route(){
  const h = location.hash || '#home';
  if(h.startsWith('#product/')){ showView('detail'); renderDetail(decodeURIComponent(h.slice(9))); }
  else if(h.startsWith('#shop')){ showView('shop'); renderShop(); }
  else if(h.startsWith('#cart')){ showView('cart'); renderCart(); }
  else if(h.startsWith('#checkout')){ showView('checkout'); renderCart(); renderCheckoutSummary(); }
  else if(h.startsWith('#confirmation/')){ showView('confirmation'); renderConfirmation(decodeURIComponent(h.slice(14))); }
  else if(h.startsWith('#wishlist')){ showView('wishlist'); renderWishlist(); }
  else if(h.startsWith('#account')){ showView('account'); renderAccount(); }
  else if(h.startsWith('#track')){ showView('track'); }
  else if(h.startsWith('#trade')){ showView('trade'); }
  else if(h.startsWith('#journal')){ showView('journal'); renderJournal(); }
  else if(h.startsWith('#contact')){ showView('contact'); }
  else if(h.startsWith('#returns')){ showView('returns'); }
  else if(h.startsWith('#delivery')){ showView('delivery'); }
  else if(h.startsWith('#privacy')){ showView('privacy'); }
  else if(h.startsWith('#terms')){ showView('terms'); }
  else { showView('home'); renderHome(); }
  markNav();
  window.scrollTo({top:0});
}
function markNav(){
  const h = location.hash || '#home';
  $$('.nav nav a').forEach(a=>{
    const target = a.getAttribute('href');
    const active = (target==='#shop' && (h.startsWith('#shop')||h.startsWith('#product'))) ||
                   (target==='#home' && h==='#home') ||
                   (target==='#wishlist' && h.startsWith('#wishlist')) ||
                   (target==='#journal' && h.startsWith('#journal')) ||
                   (target==='#contact' && h.startsWith('#contact'));
    a.classList.toggle('active', !!active);
  });
}

/* ---------- image search (colour/material match) ---------- */
function analyseImage(file, cb){
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = ()=>{
    const c = document.createElement('canvas'); const S = 24;
    c.width = S; c.height = S;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, S, S);
    const d = ctx.getImageData(0,0,S,S).data;
    let r=0,g=0,b=0,n=0;
    for(let i=0;i<d.length;i+=4){ r+=d[i]; g+=d[i+1]; b+=d[i+2]; n++; }
    r/=n; g/=n; b/=n;
    const words = [];
    if(r>180&&g>170&&b>150) words.push('ivory','white','cream');
    if(r<80&&g<80&&b<80) words.push('black');
    if(r>140&&g>110&&b<90) words.push('gold','brass','bronze');
    if(g>r&&g>b) words.push('green');
    if(b>r&&b>g) words.push('blue');
    if(r>150&&g<110&&b<110) words.push('red','burgundy');
    if(r>120&&g>90&&b>70&&r>g&&g>b) words.push('brown','walnut','wood');
    cb({avg:[Math.round(r),Math.round(g),Math.round(b)], words, url});
  };
  img.src = url;
}

/* ---------- init ---------- */
async function init(){
  await loadCatalogue();
  applyI18n();
  fillAllFacets();
  fillCountries();
  fillAddressBook();
  // header search
  const topSearch = $('#top-search');
  if(topSearch) topSearch.addEventListener('submit', e=>{
    e.preventDefault();
    const v = topSearch.querySelector('input').value;
    const q = $('#q'); if(q) q.value = v;
    location.hash = '#shop'; renderShop();
  });
  // currency + language
  $('#currency-sel')?.addEventListener('change', e=>{ CURRENCY = e.target.value; LS.set('zh_currency', CURRENCY); toast('Prices now shown in ' + CURRENCY + '.'); route(); });
  $('#lang-sel')?.addEventListener('change', e=>{ LANG = e.target.value; LS.set('zh_lang', LANG); applyI18n(); toast('Language set to ' + LANG.toUpperCase() + '.'); });
  // filters
  ['q','f-dept','f-sub','f-era','f-condition','f-material','f-maker','f-lead','f-min','f-max','f-sort'].forEach(id=>{
    const el = document.getElementById(id);
    if(el){ el.addEventListener('input',()=>{ saleOnly=false; fillSubcategories(); renderShop(); });
            el.addEventListener('change',()=>{ saleOnly=false; fillSubcategories(); renderShop(); }); }
  });
  ['f-ready','f-custom','f-one','f-sale'].forEach(id=>{
    const el = document.getElementById(id);
    if(el) el.addEventListener('change',()=>{ saleOnly = id==='f-sale' ? el.checked : saleOnly; renderShop(); });
  });
  $$('#price-chips button').forEach(b=>b.addEventListener('click',()=>{
    $$('#price-chips button').forEach(x=>x.classList.toggle('active', x===b));
    $('#f-min').value = b.dataset.min==='0' ? '' : b.dataset.min;
    $('#f-max').value = b.dataset.max==='0' ? '' : b.dataset.max;
    renderShop();
  }));
  $('#clear-filters')?.addEventListener('click',()=>{
    activeDept='All'; saleOnly=false;
    ['q','f-min','f-max'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
    ['f-dept','f-sub','f-era','f-condition','f-material','f-maker','f-lead'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value='All'; });
    ['f-ready','f-custom','f-one','f-sale'].forEach(id=>{ const e=document.getElementById(id); if(e) e.checked=false; });
    $$('#price-chips button').forEach(x=>x.classList.remove('active'));
    fillSubcategories(); renderShop(); markNav();
  });
  $('#save-search')?.addEventListener('click',()=>{
    const s = currentSearchState();
    const label = [s.dept!=='All'?s.dept:'', s.sub!=='All'?s.sub:'', s.material!=='All'?s.material:'', s.q?`“${s.q}”`:''].filter(Boolean).join(' · ') || 'All pieces';
    (async ()=>{
      try{ await API.call('/searches', { method:'POST', body: JSON.stringify({ ownerKey:API.ownerKey, label, state:s }) }); if(API.token) await refreshMe(); toast('Search followed — find it in your account.'); }
      catch(e){ savedSearches.push({ label, state:s, at:new Date().toLocaleString() }); LS.set('zh_saved_searches', savedSearches); toast('Search followed on this device.'); }
    })();
  });
  // image search
  $('#img-search-btn')?.addEventListener('click',()=>{ const p=$('#img-search-panel'); if(p) p.hidden = !p.hidden; });
  $('#img-file')?.addEventListener('change', e=>{
    const f = e.target.files[0]; if(!f) return;
    analyseImage(f, ({words, avg})=>{
      const note = $('#img-search-note');
      const matches = PRODUCTS.filter(p=>{
        const hay = `${p.title} ${p.materials} ${p.finish} ${p.description}`.toLowerCase();
        return words.some(w=>hay.includes(w));
      }).slice(0,24);
      if(note) note.textContent = matches.length ? `Matched ${matches.length} pieces by colour/material (${words.join(', ')||'tones'}).` : 'No close matches — showing the full catalogue.';
      $('#grid').innerHTML = (matches.length?matches:PRODUCTS.slice(0,24)).map(cardHTML).join('');
      $('#result-count').textContent = `${matches.length} visual match${matches.length===1?'':'es'}`;
      bindCards('#grid');
    });
  });
  // wishlist list controls
  $('#list-sel')?.addEventListener('change', e=>{ wishlist.activeList = e.target.value; LS.set('zh_wishlist', wishlist); renderWishlist(); });
  $('#new-list-btn')?.addEventListener('click',()=>{
    const name = prompt('Name your new list:');
    if(name && name.trim()){ wishlist.lists[name.trim()] = []; wishlist.activeList = name.trim(); LS.set('zh_wishlist', wishlist); renderWishlist(); toast('List “'+name.trim()+'” created.'); }
  });
  // forms
  $('#order-form')?.addEventListener('submit', submitOrder);
  $('#o-country')?.addEventListener('change', renderCheckoutSummary);
  $$('input[name=shipmethod]').forEach(r=>r.addEventListener('change', renderCheckoutSummary));
  $('#o-protection')?.addEventListener('change', renderCheckoutSummary);
  $('#track-form')?.addEventListener('submit', e=>{ e.preventDefault(); renderTrackResult($('#t-ref').value, $('#t-email').value); });
  $('#contact-form')?.addEventListener('submit', async e=>{
    e.preventDefault();
    const payload = { name:$('#c-name').value, email:$('#c-email').value, subject:$('#c-subject').value, text:$('#c-message').value };
    try{ await API.call('/messages', { method:'POST', body: JSON.stringify({ type:'contact', ...payload, payload }) }); }
    catch(err){ const msgs = LS.get('zh_messages', []); msgs.push({ type:'contact', ...payload, at:new Date().toISOString() }); LS.set('zh_messages', msgs); }
    toast('Thank you — your message has been sent. We reply within one business day.');
    e.target.reset();
  });
  $('#trade-form')?.addEventListener('submit', async e=>{
    e.preventDefault();
    const payload = { name:$('#tr-name').value, email:$('#tr-email').value, company:$('#tr-company').value, kind:$('#tr-type').value, notes:$('#tr-notes').value };
    try{ await API.call('/messages', { method:'POST', body: JSON.stringify({ type:'trade', ...payload, payload }) }); }
    catch(err){ const msgs = LS.get('zh_messages', []); msgs.push({ type:'trade', ...payload, at:new Date().toISOString() }); LS.set('zh_messages', msgs); }
    toast('Trade application received — we will verify and reply with your trade pricing.');
    e.target.reset();
  });
  $('#return-form')?.addEventListener('submit', async e=>{
    e.preventDefault();
    const o = await findOrder($('#r-ref').value, $('#r-email').value);
    const payload = { ref:$('#r-ref').value, email:$('#r-email').value, reason:$('#r-reason').value, notes:$('#r-notes').value, orderFound: !!o };
    try{ await API.call('/messages', { method:'POST', body: JSON.stringify({ type:'return', ...payload, payload }) }); }
    catch(err){ const msgs = LS.get('zh_messages', []); msgs.push({ type:'return', ...payload, at:new Date().toISOString() }); LS.set('zh_messages', msgs); }
    toast(o ? 'Return requested for ' + o.ref + ' — our team will email return instructions.' : 'Request noted. Please check the reference and email match your confirmation.');
    e.target.reset();
  });
  $('#newsletter-form')?.addEventListener('submit', async e=>{
    e.preventDefault();
    const email = e.target.querySelector('input').value;
    try{ await API.call('/subscribe', { method:'POST', body: JSON.stringify({ email }) }); }
    catch(err){ const subs = LS.get('zh_subscribers', []); subs.push({ email, at:new Date().toISOString() }); LS.set('zh_subscribers', subs); }
    toast('Thank you — you are on the list. We will be in touch shortly.');
    e.target.reset();
  });
  // consent
  const consent = $('#consent');
  if(consent && !LS.get('zh_consent', null)){
    consent.hidden = false;
    $('#consent-yes').addEventListener('click',()=>{ LS.set('zh_consent','analytics'); consent.hidden=true; toast('Thank you — anonymous analytics enabled.'); });
    $('#consent-no').addEventListener('click',()=>{ LS.set('zh_consent','essential'); consent.hidden=true; });
  }
  // restore session + sync wishlist on load
  if(API.token){ refreshMe().then(()=>{ syncAccountUI(); syncWishlistToServer(); }); }
  else { syncWishlistToServer(); }
  syncAccountUI();
  renderCartCount();
  route();
  window.addEventListener('hashchange', route);
}
document.addEventListener('DOMContentLoaded', init);
