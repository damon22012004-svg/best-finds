// Litbuy / USFans Best Finds – liest data/products.json und baut die Seite.
// Einstellungen kommen aus window.SITE (siehe index.html). Creator-Seiten setzen zusätzlich SITE.creator.
(function () {
  const S = Object.assign({ agent: 'Litbuy', accent: '#FFD21F', base: './', code: 'DAMON', signup: '#', linkKey: 'litbuy', track: '' }, window.SITE || {});
  document.documentElement.style.setProperty('--accent', S.accent);
  const CAT = { mine: 'Damons Orders', women: 'Women', outfits: 'Outfits', archive: 'Archive', oldmoney: 'Old Money & Grish', shoes: 'Schuhe', jackets: 'Jacken', hoodies: 'Hoodies', tees: 'T-Shirts', pants: 'Hosen', shorts: 'Shorts', acc: 'Caps & Accessoires', other: 'Home & Lifestyle' };
  const ORDER = ['women', 'outfits', 'archive', 'oldmoney', 'shoes', 'jackets', 'hoodies', 'tees', 'pants', 'shorts', 'acc', 'other'];
  const TILE_IMG = { mine: 1, outfits: 1, archive: 1, shoes: 1, jackets: 1, hoodies: 1, tees: 1, pants: 1, shorts: 1, acc: 1, other: 1 };
  const PAGE = 48;
  const app = document.getElementById('app');
  let ALL = [], BYID = new Map(), OUTFITS = [], CREATORS = [], POPULAR = [], shown = PAGE, wsub = 'Alle', gsub = 'Alle';

  // ---------- Speicher (Merkliste, Creator) – im Browser des Besuchers ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  let MERK = store.get('bf-merk', []);
  const isMerk = (id) => MERK.includes(id);
  function toggleMerk(id) { MERK = isMerk(id) ? MERK.filter((x) => x !== id) : [id, ...MERK]; store.set('bf-merk', MERK); }

  // Creator: nur auf der Creator-Seite (SITE.creator) gelten seine Codes.
  // Die Hauptseite zeigt IMMER Damons Code (DAMON / DB40) – kein gemerkter Creator mehr.
  const agentOf = (c) => c.agent || 'litbuy';
  const CR = S.creator || null;
  const CODE = S.linkKey === 'usfans' ? ((CR && CR.usfans) || S.code) : ((CR && CR.code) || S.code);
  const SIGNUP = CR ? (S.linkKey === 'usfans' ? 'https://www.usfans.com/register?ref=' + (CR.usfans || S.code) : 'https://litbuy.com/register?inviteCode=' + (CR.invite || '')) : S.signup;
  const link = (p) => {
    let u = p[S.linkKey] || '#';
    if (CR && S.linkKey === 'litbuy' && CR.invite) u = u.replace(/inviteCode=[^&]*/, 'inviteCode=' + CR.invite);
    if (CR && S.linkKey === 'usfans' && CR.usfans) u = u.replace(/ref=[^&]*/, 'ref=' + CR.usfans);
    return u;
  };

  // Klick-Zählung: schickt Produkt + Creator an S.track (wenn eingerichtet)
  // ---------- Statistik (Umami, ohne Cookies) ----------
  // S.umami = Website-ID aus cloud.umami.is. Zählt Seitenaufrufe + Ereignisse (Produkt-Klick, Registrieren, Discord …).
  if (S.umami) {
    const sc = document.createElement('script');
    sc.defer = true; sc.src = 'https://cloud.umami.is/script.js'; sc.dataset.websiteId = S.umami;
    sc.dataset.autoTrack = 'false';   // Seitenaufrufe selbst melden, damit #/Kategorien als eigene Seiten zählen
    sc.onload = () => pageview();
    document.head.appendChild(sc);
  }
  const who = () => (CR ? CR.slug : 'damon');
  function ev(name, data) { try { if (window.umami) window.umami.track(name, Object.assign({ creator: who(), agent: S.linkKey }, data || {})); } catch (e) {} }
  function pageview() {
    try { if (window.umami) window.umami.track((p) => Object.assign({}, p, { url: location.pathname + (location.hash.slice(1) || '/'), title: document.title })); } catch (e) {}
  }
  window.addEventListener('hashchange', () => setTimeout(pageview, 50));
  function track(id) {
    const p = BYID.get(id);
    ev('Produkt-Klick', p ? { produkt: nice(p.name).slice(0, 80), id, kategorie: CAT[p.category] || p.category, verkaeufer: p.seller } : { id });
    if (!S.track) return;
    const body = JSON.stringify({ id, c: CR ? CR.slug : '', a: S.linkKey });
    try { navigator.sendBeacon(S.track, body); } catch (e) {}
  }
  // Registrieren-, Discord- und TikTok-Klicks überall auf der Seite (auch im Pop-up)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]'); if (!a) return;
    const h = a.href;
    if (/litbuy\.com\/register|usfans\.com\/register|litbuy\.com\/\?inviteCode/.test(h)) ev('Registrieren', { wo: a.closest('.ag-back') ? 'Pop-up' : a.closest('.slider') ? 'Banner' : a.closest('.bar') ? 'Laufband' : 'Seite' });
    else if (/discord\.gg/.test(h)) ev('Discord-Klick');
    else if (/tiktok\.com/.test(h)) ev('TikTok-Klick');
  }, true);
  document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('[data-imgsearch]')) ev('Bildersuche'); }, true);

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Namen aufräumen: Preis-Präfixe wie "/€18", Reste wie "✅] ·", HTML-Codes
  const nice = (n) => String(n || '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/^[\s/✅\]\[·|-]*(€?\s*\d+([.,]\d+)?\s*€?)?\s*[·|-]?\s*/, '').replace(/^["“]|["”]$/g, '').trim() || n;
  // Angezeigter Preis: Originalpreis beim Verkäufer (Weidian/Taobao/1688) in ¥, zum echten Kurs in $ umgerechnet
  const CNY_USD = 0.15;   // Mittelkurs Nov. 2026
  const cnyOf = (p) => p.priceCny || (p.priceUsd ? p.priceUsd / 0.177 : null);   // Litbuy rechnet ca. 0,177 $/¥
  const usd = (p) => { const c = cnyOf(p); return c ? c * CNY_USD : 0; };
  const price = (p) => { const c = cnyOf(p); return c ? '$' + (c * CNY_USD).toFixed(2) + ' <small class="shop">Shoppreis ¥' + Math.round(c) + '</small>' : (p.priceEur ? 'ca. ' + p.priceEur + ' €' : ''); };
  // ---------- Marken-Erkennung ----------
  // Filter auf Kategorieseiten nach Marke statt nach Verkäufer. Erkennt auch verschleierte Namen (L🔥C🔥ST🔥, BLCG, BOTTEEGA VEN* …).
  const BRANDS = [
    ['Jordan', 'air jordan|jordan|aj ?[1-9]\\b'],
    ['Off-White', 'off ?white|virgil abloh|be right'],
    ['Golden Goose', 'golden ?goose|ggdb'],
    ['Nike', 'nike|kobe|\\bja ?[1-9]\\b|lebron|kd ?1[0-9]|vapormax|[a-z]{2}[0-9]{4} ?-? ?[0-9]{3}\\b|air force|af1|air max|airmax|dunk|vomero|pegasus|mercurial|nocta|cortez|shox|\\btn\\b|zoom|tech fleece'],
    ['Adidas', 'adidas|adizero|campus|samba|gazelle|superstar|forum|yeezy|eezy|spezial|taekwondo|sl ?72|handball'],
    ['New Balance', 'new ?balance|\\bnb\\b'],
    ['Asics', 'asics|gel|kayano|nyc'],
    ['Salomon', 'salomon|xt ?(6|evo|4|whisper)|speedcross|acs pro'],
    ['On', 'on running|cloudtilt|cloudmonster|cloudsurfer|cloudnova'],
    ['Hoka', 'hoka|tor summit|ora primo|ora recovery|bondi|clifton|mafate'],
    ['Balenciaga', 'balenciaga|blcg|triple s|\\b3xl\\b|10xl|defender'],
    ['Alexander McQueen', 'mc ?queen|mcq'],
    ['Maison Margiela', 'margiela|mm6|tabi'],
    ['Bottega Veneta', 'bottega|botteega|\\bbv\\b|orbit'],
    ['Louis Vuitton', 'louis ?vuitton|vuitton|\\blv\\b'],
    ['Gucci', 'gucci|\\bgci\\b'],
    ['Prada', 'prada|\\bpra\\b'],
    ['Miu Miu', 'miu ?miu'],
    ['Dior', 'dior|b ?2[2-9]|b ?30'],
    ['Chanel', 'chanel'],
    ['Hermès', 'herm[eè]s|\\bherm\\b|bouncing|chypre|oran\\b|izmir'],
    ['Loewe', 'loewe'],
    ['Fendi', 'fendi'],
    ['Celine', 'celine'],
    ['Burberry', 'burberry|bu ?rry'],
    ['Valentino', 'valentino'],
    ['Versace', 'versace'],
    ['Givenchy', 'givenchy'],
    ['Saint Laurent', 'saint laurent|\\bysl\\b'],
    ['Moncler', 'moncler|montbeliard|galion|maya|\\bmc with nfc'],
    ['Canada Goose', 'canada goose|langford|rossclair|macmillan|black badge|chilliwack|expedition parka'],
    ['The North Face', 'north face|\\btnf\\b|nuptse'],
    ['Stone Island', 'stone island'],
    ['C.P. Company', 'cp company|c p company'],
    ["Arc'teryx", 'arc ?teryx'],
    ['Ralph Lauren', 'ralph|raphauen|rlphlrn|polo rl'],
    ['Lacoste', 'lacoste|lcst'],
    ['Loro Piana', 'loro ?piana'],
    ['Zegna', 'zegna'],
    ['Brunello Cucinelli', 'brunello|cucinelli'],
    ['Kiton', 'kiton'],
    ['Amiri', 'amiri'],
    ['Rick Owens', 'rick ?owens|\\bro\\b|drkshdw'],
    ['Supreme', 'supreme|\\bsup\\b'],
    ['Bape', 'bape|bathing ape'],
    ['Stüssy', 'st[uü]ssy|\\bstu\\b'],
    ['Corteiz', 'corteiz|cortiez|crtz|c rt z'],
    ['Sp5der', 'sp5der|spider worldwide'],
    ['Hellstar', 'hellstar'],
    ['Chrome Hearts', 'chrome hearts'],
    ['Fear of God', 'essentials|fear of god|\\bfog\\b'],
    ['Denim Tears', 'denim tears'],
    ['ASSC', 'assc|anti social'],
    ['Eric Emanuel', 'eric emanuel|\\bee\\b'],
    ['Godspeed', 'godspeed'],
    ['Ksubi', 'ksubi'],
    ['Acne Studios', 'acne'],
    ['Represent', 'represent'],
    ['Trapstar', 'trapstar'],
    ['Palm Angels', 'palm angels'],
    ['Gallery Dept', 'gallery dept'],
    ['Vetements', 'vetements'],
    ['Raf Simons', 'raf simons'],
    ['Dsquared2', 'dsquared|\\bdsq'],
    ['Carhartt', 'carhartt'],
    ['Dr. Martens', 'dr ?mart|martens'],
    ['Birkenstock', 'birken'],
    ['UGG', '\\bugg\\b|tasman|tazz'],
    ['Crocs', 'crocs'],
    ['Veja', 'veja'],
    ['Timberland', 'timberland'],
    ['Vans', '\\bvans\\b|skool'],
    ['Converse', 'converse|chuck|all ?star|1970s'],
    ['Puma', 'puma'],
    ['Mizuno', 'mizuno'],
    ['Norda', 'norda'],
    ['Mobius', 'mobius'],
    ['Fyredwrld', 'fyredwrld'],
    ['Solva', 'solva'],
    ['Cartier', 'cartier'],
    ['Vivienne Westwood', 'vivienne ?west?wood|westood'],
    ['Syna World', 'syna'],
    ['Altra', 'altra'],
    ['Mihara Yasuhiro', 'mihara'],
    ['Onitsuka Tiger', 'onitsuka|mexico 66'],
    ['Rolex', 'rolex'],
  ].map(([n, r]) => [n, new RegExp('(^|[^a-z0-9])(' + r + ')', 'i')]);
  const OTHER = 'Sonstige';
  const BRAND_CACHE = new Map();
  function brandOf(p) {
    if (BRAND_CACHE.has(p)) return BRAND_CACHE.get(p);
    // Emojis/Sterne entfernen, damit z. B. "L🔥C🔥ST🔥" → "LCST" wird
    const t = String(p.name || '').replace(/&#x27;/g, "'").replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF*]/gu, '').replace(/[’']/g, '').toLowerCase();
    let b = null;
    for (const [n, re] of BRANDS) if (re.test(t)) { b = n; break; }
    if (!b && p.brand) b = p.brand;
    b = b || OTHER;
    BRAND_CACHE.set(p, b);
    return b;
  }
  const group = brandOf;
  // Gleiches Produkt (gleicher Link) nur einmal zeigen – z. B. wenn es in mehreren Sheet-Abschnitten steht
  const U = (arr) => { const seen = new Set(); return arr.filter((p) => { const k = p[S.linkKey]; if (seen.has(k)) return false; seen.add(k); return true; }); };
  const isNew = (p) => p.firstSeen && (Date.now() - new Date(p.firstSeen)) / 864e5 < 7;
  const heart = (on) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z"/></svg>`;

  // ---------- Größenrechner ----------
  // Mit Größentabelle des Verkäufers (data/sizes.json): Maße vergleichen. Ohne: Schätzung nach Produktart.
  const CLOTHES = new Set(['jackets', 'hoodies', 'tees', 'pants', 'shorts', 'archive']);
  const WOMEN_SUBS = /jacke|sweater|polo|kleid|rock|top|shorts|hoodie|hose|t-shirt/i;
  const NO_SIZE = /\b(cap|hat|beanie|belt|bag|wallet|sock|glasses|ring|necklace|bracelet|shoe|sneaker|boot)s?\b|帽|包|袜|皮带|眼镜|鞋|靴/i;
  function needsSize(p) { return (CLOTHES.has(p.category) || (p.category === 'oldmoney' && /Jacken|Hoodies|T-Shirts|Hosen|Shorts/.test(p.sub || '')) || (p.category === 'women' && WOMEN_SUBS.test(p.sub || ''))) && !NO_SIZE.test(p.name || ''); }
  const RULER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M3 15.5 15.5 3 21 8.5 8.5 21z"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/></svg>';
  let SIZES = null;
  const loadSizes = () => SIZES ? Promise.resolve(SIZES) : fetch(S.base + 'data/sizes.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((d) => (SIZES = d));
  const LETTERS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'];
  const isBottom = (p) => p.category === 'pants' || p.category === 'shorts' || /hose|shorts|rock/i.test(p.sub || '') || /\b(pants|jeans|trousers|shorts|joggers|cargo|denim)\b|裤/i.test(p.name || '');
  // Körpermaße grob aus Größe + Gewicht schätzen (Umfang in cm)
  function body(m) {
    const bmi = m.w / Math.pow(m.h / 100, 2);
    return m.g === 'f' ? { chest: 56 + 1.6 * bmi, waist: 26 + 2.0 * bmi } : { chest: 60 + 1.7 * bmi, waist: 30 + 2.2 * bmi };
  }
  const EASE = { top: { tight: 6, normal: 12, over: 22 }, jacket: { tight: 10, normal: 16, over: 26 }, bottom: { tight: -2, normal: 0, over: 3 } };
  function recommend(p, chart, m) {
    const b = body(m), bottom = isBottom(p), jacket = p.category === 'jackets' || /jacke/i.test(p.sub || '');
    const ease = (bottom ? EASE.bottom : jacket ? EASE.jacket : EASE.top)[m.fit];
    const key = bottom ? 'waist' : 'chest';
    const need = b[key] + ease;
    if (chart && chart.ref) {
      // Verkäufer gibt Körpergröße/Gewicht pro Größe an -> nächster Eintrag
      const near = chart.ref.map((r) => [Math.abs(r[0] - m.h) / 5 + Math.abs(r[1] - m.w) / 4, r]).sort((a, b) => a[0] - b[0])[0][1];
      let size = near[2];
      const order = chart.sizes || [...new Set(chart.ref.map((r) => r[2]))];
      const j = order.indexOf(size);
      if (j >= 0 && m.fit !== 'normal') size = order[Math.max(0, Math.min(order.length - 1, j + (m.fit === 'over' ? 1 : -1)))];
      return { size, exact: true, idx: chart.sizes ? chart.sizes.indexOf(size) : -1,
        why: `Der Verkäufer empfiehlt ${near[2]} für ${near[0]} cm / ${near[1]} kg${size !== near[2] ? ` – für deinen ${m.fit === 'over' ? 'Oversized' : 'engen'} Look eine Nummer ${m.fit === 'over' ? 'größer' : 'kleiner'}` : ''}.` };
    }
    if (chart && chart.sizes && chart[key]) {
      const vals = chart[key];
      let i = vals.findIndex((v) => v >= need);
      const over = i < 0; if (over) i = vals.length - 1;
      const diff = Math.round(vals[i] - b[key]);
      return { size: chart.sizes[i], exact: true, over, idx: i,
        why: `${bottom ? 'Bund' : 'Brustumfang'} des Teils in ${chart.sizes[i]}: ${Math.round(vals[i])} cm · dein geschätzter Umfang: ${Math.round(b[key])} cm (${diff >= 0 ? '+' : ''}${diff} cm Spielraum)` };
    }
    // Schätzung ohne Tabelle: EU-Größe aus dem Körperumfang, +1 weil chinesische Größen meist kleiner ausfallen
    const steps = bottom ? (m.g === 'f' ? [66, 72, 78, 84, 90, 96, 102] : [72, 78, 84, 90, 96, 102, 108]) : (m.g === 'f' ? [82, 88, 94, 100, 106, 112, 118] : [88, 96, 104, 112, 120, 128, 136]);
    let i = steps.findIndex((v) => b[key] < v); if (i < 0) i = steps.length;
    i = Math.min(LETTERS.length - 1, i + 1 + (m.fit === 'over' ? 1 : 0) - (m.fit === 'tight' ? 1 : 0));
    return { size: LETTERS[Math.max(0, i)], exact: false, why: 'Schätzung nach Produktart – chinesische Größen fallen meist eine Nummer kleiner aus, das ist schon eingerechnet.' + (bottom ? ` Bundweite ca. W${Math.round(b.waist / 2.54)}.` : '') };
  }
  let szP = null, szChart = null;
  const szM = () => Object.assign({ h: '', w: '', g: 'm', fit: 'normal' }, store.get('bf-size', {}));
  function sizeOut() {
    const p = szP, c = szChart, m = szM();
    const ok = m.h >= 120 && m.h <= 230 && m.w >= 30 && m.w <= 250;
    const r = ok ? recommend(p, c, m) : null;
    const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" class="${m[k] === v ? 'on' : ''}" data-szset="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const cols = c && c.sizes ? ['chest', 'waist', 'length', 'shoulder'].filter((k) => c[k]) : [];
    const LBL = { chest: 'Brust (Umfang)', waist: 'Bund (Umfang)', length: 'Länge', shoulder: 'Schulter' };
    return `<div class="szres">${r ? `<small>${r.exact ? 'Laut Größentabelle des Verkäufers' : 'Unsere Empfehlung'}</small><b>${esc(r.size)}</b><p>${esc(r.why)}${r.over ? ' Auch die größte Größe ist knapp – lieber eine andere Variante wählen.' : ''}</p>`
        : '<p class="muted">Gib deine Größe und dein Gewicht ein.</p>'}</div>
      ${cols.length ? `<div class="sztab"><table><tr><th>Größe</th>${cols.map((k) => `<th>${LBL[k]}</th>`).join('')}</tr>${c.sizes.map((s, i) => `<tr class="${r && r.exact && r.idx === i ? 'on' : ''}"><td>${esc(s)}</td>${cols.map((k) => `<td>${Math.round(c[k][i])}</td>`).join('')}</tr>`).join('')}</table></div>` : ''}
      ${c && c.ref ? `<div class="sztab"><table><tr><th>Körpergröße</th><th>Gewicht</th><th>Größe</th></tr>${c.ref.map((x) => `<tr class="${r && r.size === x[2] ? 'on' : ''}"><td>${x[0]} cm</td><td>${x[1]} kg</td><td>${esc(x[2])}</td></tr>`).join('')}</table></div>` : ''}
      ${c && c.img ? `<details ${cols.length ? '' : 'open'}><summary>Original-Größentabelle vom Verkäufer</summary><img src="${S.base}${esc(c.img)}" alt="Größentabelle" loading="lazy"></details>` : ''}`;
  }
  function sizeHtml() {
    const p = szP, m = szM();
    const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" class="${m[k] === v ? 'on' : ''}" data-szset="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    return `<div class="szbox" role="dialog" aria-modal="true" aria-label="Größenrechner">
      <button class="szx" data-szclose aria-label="Schließen">×</button>
      <h3>Welche Größe passt dir?</h3><p class="muted">${esc(nice(p.name))}</p>
      <div class="szf"><label>Größe <span><input type="number" inputmode="numeric" data-szin="h" value="${esc(m.h)}" placeholder="180"> cm</span></label>
        <label>Gewicht <span><input type="number" inputmode="numeric" data-szin="w" value="${esc(m.w)}" placeholder="75"> kg</span></label></div>
      ${seg('g', [['m', 'Mann'], ['f', 'Frau']])}
      ${seg('fit', [['tight', 'Eng'], ['normal', 'Normal'], ['over', 'Oversized']])}
      <div class="szout">${sizeOut()}</div>
      <p class="muted sznote">Maße sind Richtwerte (±2 cm). Im Zweifel lieber eine Nummer größer.</p>
      <a class="btn" href="${esc(link(p))}" target="_blank" rel="noopener" data-sztrack>Bei ${S.agent} ansehen →</a></div>`;
  }
  const szLayer = document.createElement('div'); szLayer.className = 'szlayer'; szLayer.hidden = true; document.body.appendChild(szLayer);
  function openSize(id) {
    szP = BYID.get(id); if (!szP) return;
    szChart = null; szLayer.innerHTML = sizeHtml(); szLayer.hidden = false; document.body.classList.add('noscroll');
    loadSizes().then((d) => { if (szP && szP.id === id) { szChart = d[id] || null; const o = szLayer.querySelector('.szout'); if (o) o.innerHTML = sizeOut(); } });
  }
  function closeSize() { szLayer.hidden = true; szLayer.innerHTML = ''; szP = null; document.body.classList.remove('noscroll'); }
  szLayer.addEventListener('click', (e) => {
    if (e.target === szLayer || e.target.closest('[data-szclose]')) return closeSize();
    const b = e.target.closest('[data-szset]');
    if (b) { const m = szM(); m[b.dataset.szset] = b.dataset.v; store.set('bf-size', m); szLayer.innerHTML = sizeHtml(); }
    if (e.target.closest('[data-sztrack]') && szP) track(szP.id);
  });
  szLayer.addEventListener('input', (e) => {
    const i = e.target.closest('[data-szin]'); if (!i) return;
    const m = szM(); m[i.dataset.szin] = +i.value || ''; store.set('bf-size', m);
    const o = szLayer.querySelector('.szout'); if (o) o.innerHTML = sizeOut();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !szLayer.hidden) closeSize(); });

  function card(p, badge) {
    const img = p.img ? `<img loading="lazy" src="${S.base}${esc(p.img)}" alt="${esc(nice(p.name))}">` : 'Kein Bild';
    return `<a class="card" href="${esc(link(p))}" target="_blank" rel="noopener" data-id="${esc(p.id)}">
      <span class="im">${img}${badge && isNew(p) ? '<span class="new">NEU</span>' : ''}
        <button class="merk ${isMerk(p.id) ? 'on' : ''}" data-merk="${esc(p.id)}" aria-label="Merken" title="Auf die Merkliste">${heart(isMerk(p.id))}</button>
        ${needsSize(p) ? `<button class="szb" data-size="${esc(p.id)}" aria-label="Größe berechnen" title="Welche Größe passt mir?">${RULER}<span>Größe</span></button>` : ''}</span>
      <span class="tx"><b>${esc(nice(p.name))}</b><small>${esc(p.sub || p.seller)}</small><em>${price(p)}</em></span></a>`;
  }

  function outfitCard(o) {
    const items = o.items.map((id) => BYID.get(id)).filter(Boolean);
    const total = items.reduce((s, p) => s + usd(p), 0);
    return `<a class="ocard" href="#/o/${esc(o.id)}"><span class="oim">${items.slice(0, 4).map((p) => `<img loading="lazy" src="${S.base}${esc(p.img)}" alt="">`).join('')}</span>
      <span class="tx"><b>${esc(o.title)}</b><small>${items.length} Teile · ${esc(o.desc || '')}</small><em>Komplett ca. $${total.toFixed(0)}</em></span></a>`;
  }

  // Swipe-Banner auf der Startseite
  function slider() {
    const LB = S.linkKey !== 'usfans';
    const B = S.base + 'img/banner/';
    const dc = S.discord && S.discord !== '#' ? esc(S.discord) : '#';
    // gemerkte Creatorin: ihr Profilbild statt des %-Kreises
    const crc = CR && CREATORS.find((x) => x.slug === CR.slug && x.img);
    const coin = crc ? `<a class="coin cav2" href="${S.pages || S.base}${esc(crc.slug)}/" style="background-image:url('${S.base}${esc(crc.img)}')" aria-label="${esc(crc.name)}"></a>` : '<div class="coin">%</div>';
    const s1 = LB ? `<div class="sl s1">${coin}
        <div class="tag">Neu bei ${S.agent}?</div>
        <h3><em>40% Off</em><br>Shipping</h3>
        <p>+ <b>$680</b> Coupon Codes für deinen Account</p>
        <div class="cp">Code <b>${esc(CODE)}</b></div>
        <a class="go" href="${esc(SIGNUP)}" target="_blank" rel="noopener">Jetzt sichern →</a></div>`
      : `<div class="sl s1">${coin}
        <div class="tag">Neu bei ${S.agent}?</div>
        <h3>Jetzt<br><em>Rabatt</em> sichern</h3>
        <p>Kostenlos registrieren und alle Finds direkt bestellen.</p>
        <div class="cp">Code <b>${esc(CODE)}</b></div>
        <a class="go" href="${esc(SIGNUP)}" target="_blank" rel="noopener">Jetzt registrieren →</a></div>`;
    const slides = [s1,
      `<div class="sl s2"><div class="snow"></div><div class="pics"><img src="${B}w1.png" alt=""><img src="${B}w2.png" alt=""><img src="${B}w3.png" alt=""></div>
        <h3>Winter<br>Finds</h3><p>Daunenjacken, Puffer und Westen für den Winter.</p>
        <a class="go" href="#/k/jackets">Jetzt shoppen →</a></div>`,
      `<div class="sl s3"><div class="neon">%</div><div class="pics"><img src="${B}d1.png" alt=""><img src="${B}d2.png" alt=""></div>
        <h3>Deals</h3><p>Top Marken. Beste Preise. Die beliebtesten Finds.</p>
        <a class="go" href="#/beliebt">Jetzt shoppen →</a></div>`,
      `<div class="sl s4"><div class="chat"><b>R3P Community</b><small>online</small><span># finds</span><span># support</span><span># hauls</span></div>
        <h3>Join unseren Discord</h3><p>Fragen? Hilfe beim Bestellen? Neue Finds jeden Tag.</p>
        <a class="go" href="${dc}" target="_blank" rel="noopener">Server beitreten →</a></div>`];
    return `<div class="slider"><div class="track">${slides.join('')}</div>
      <div class="dots">${slides.map((_, i) => `<i data-sl="${i}"${i ? '' : ' class="on"'}></i>`).join('')}</div></div>`;
  }
  let slI = 0;
  function slTo(i) { const t = document.querySelector('.slider .track'); if (t) t.scrollTo({ left: i * t.clientWidth, behavior: 'smooth' }); }
  setInterval(() => { const t = document.querySelector('.slider .track'); if (!t || document.hidden) return; const n = t.children.length; slI = (Math.round(t.scrollLeft / t.clientWidth) + 1) % n; slTo(slI); }, 5000);
  document.addEventListener('scroll', (e) => {
    const t = e.target; if (!t.classList || !t.classList.contains('track')) return;
    const i = Math.round(t.scrollLeft / t.clientWidth);
    t.parentNode.querySelectorAll('.dots i').forEach((d, k) => d.classList.toggle('on', k === i));
  }, true);
  document.addEventListener('click', (e) => { const d = e.target.closest('[data-sl]'); if (d) slTo(+d.dataset.sl); });

  function head() {
    const cats = ORDER.filter((c) => c === 'outfits' ? OUTFITS.length : ALL.some((p) => p.category === c));
    const route = location.hash.slice(2);
    const bt = S.linkKey !== 'usfans' ? `★ Registrier dich bei ${S.agent}: 40% Off Shipping + $680 Coupon Codes · Code ${esc(CODE)} &nbsp;&nbsp;` : `★ Jetzt über ${S.agent} registrieren · Code ${esc(CODE)} für deinen Rabatt &nbsp;&nbsp;`;
    return `<a class="bar tick" href="${esc(SIGNUP)}" target="_blank" rel="noopener"><span>${bt.repeat(4)}</span><span aria-hidden="true">${bt.repeat(4)}</span></a>
    <header><div class="wrap"><div class="head">
      <a class="logo" href="#/"><i>${S.agent[0]}</i><span>${S.agent} <b>Best Finds</b></span></a>
      <form class="search" onsubmit="location.hash='#/suche/'+encodeURIComponent(this.q.value);return false">
        <input name="q" type="search" placeholder="Produkte oder Marken suchen" aria-label="Suchen" value="${esc(decodeURIComponent((route.match(/^suche\/(.*)/) || [])[1] || ''))}">
        <label class="cam" title="Mit Foto suchen" aria-label="Mit Foto suchen"><input type="file" accept="image/*" data-imgsearch hidden>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></label>
        <span aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B0B0C" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span></form>
      <a class="btn ghost merkbtn" href="#/merkliste" title="Merkliste">${heart(MERK.length)}<span>Merkliste</span><i data-merkcount>${MERK.length || ''}</i></a>
      <a class="btn" href="${esc(SIGNUP)}" target="_blank" rel="noopener">Registrieren</a>
    </div><nav class="cats" aria-label="Kategorien">
      <a class="chip ${route === 'neu' ? 'on' : 'hl'}" href="#/neu">Neu heute</a>
      ${cats.map((c) => `<a class="chip ${route === 'k/' + c ? 'on' : c === 'women' || c === 'archive' || c === 'oldmoney' ? 'hl' : ''}" href="#/k/${c}">${CAT[c]}</a>`).join('')}
    </nav>${catIcons()}</div></header>`;
  }

  function tile(c, count, href) {
    const bg = TILE_IMG[c] ? ` style="--bg:url('${S.base}img/tiles/${c}.jpg')"` : '';
    return `<a class="tile${bg ? ' pic' : ''}" href="${href || '#/k/' + c}"${bg}><strong>${CAT[c] || c}</strong><small>${count}</small><span>Alle ansehen</span></a>`;
  }

  // ---------- Handy-Ansicht: Kategorie-Symbole, Kategorie-Banner, Leiste unten ----------
  const catCount = (c) => (c === 'outfits' ? OUTFITS.length : ALL.filter((p) => p.category === c).length);
  const catImg = (c) => {
    if (TILE_IMG[c]) return `${S.base}img/tiles/${c}.jpg`;
    const p = ALL.find((x) => x.category === c && x.img);
    return p ? S.base + p.img : '';
  };
  const shownCats = () => ORDER.filter((c) => catCount(c) > 0);
  function catIcons() {
    const route = location.hash.slice(2);
    const nd = newestDay(); const np = ALL.find((p) => p.firstSeen === nd && p.img);
    const items = [['neu', 'Neu', '#/neu', np ? S.base + np.img : catImg('shoes')], ...shownCats().slice(0, 6).map((c) => [c, CAT[c].replace('Caps & Accessoires', 'Accessoires').replace('Home & Lifestyle', 'Lifestyle'), '#/k/' + c, catImg(c)])];
    return `<nav class="icats" aria-label="Kategorien">${items.map(([k, n, h, im]) => `<a href="${h}" class="${route === (k === 'neu' ? 'neu' : 'k/' + k) ? 'on' : ''}"><span${im ? ` style="background-image:url('${im}')"` : ''}></span><b>${esc(n)}</b></a>`).join('')}
      <a href="#/kat" class="${route === 'kat' ? 'on' : ''}"><span class="more">•••</span><b>Mehr</b></a></nav>`;
  }
  function catBanners(limit) {
    const cs = shownCats().slice(0, limit || 99);
    return `<div class="cbgrid">${cs.map((c) => { const im = catImg(c); return `<a class="cb" href="#/k/${c}"${im ? ` style="--bg:url('${im}')"` : ''}><b>${esc(CAT[c])}</b><small>${catCount(c)} ${c === 'outfits' ? 'Looks' : 'Produkte'}</small><i>→</i></a>`; }).join('')}</div>`;
  }
  // ---------- „Entdecken“: Style-Karten wie bei StylesFinder (großes Bild + 3 Produkte) ----------
  const STYLE_ORDER = ['women', 'oldmoney', 'archive', 'outfits', 'shoes', 'jackets', 'hoodies', 'tees', 'pants', 'shorts', 'acc', 'other'];
  function styleCard(c) {
    const pool = c === 'outfits' ? OUTFITS.flatMap((o) => o.items).map((id) => BYID.get(id)).filter((p) => p && p.img) : U(ALL.filter((p) => p.category === c && p.img));
    if (!pool.length) return '';
    const popSet = new Set(POPULAR);
    const ranked = [...pool.filter((p) => popSet.has(p.id)), ...pool.filter((p) => !popSet.has(p.id))];
    const three = []; const seen = new Set();
    for (const p of ranked) { if (!seen.has(p.img)) { seen.add(p.img); three.push(p); } if (three.length === 3) break; }
    const v = pool.map(usd).filter((x) => x > 0);
    const info = c === 'outfits' ? `${OUTFITS.length} Looks` : v.length ? `$${Math.max(1, Math.floor(Math.min(...v)))} – $${Math.ceil(Math.max(...v))}` : `${pool.length} Produkte`;
    const im = catImg(c);
    return `<div class="sty"><a class="bg" href="#/k/${c}" aria-label="${esc(CAT[c])} ansehen"${im ? ` style="background-image:url('${im}')"` : ''}></a>
      <div class="th">${three.map((p) => `<a href="${esc(link(p))}" target="_blank" rel="noopener" data-id="${esc(p.id)}" title="${esc(nice(p.name))}"><img loading="lazy" src="${S.base}${esc(p.img)}" alt="${esc(nice(p.name))}"></a>`).join('')}</div>
      <a class="ft" href="#/k/${c}"><span><b>${esc(CAT[c])}</b><small>${info}</small></span><i>→</i></a></div>`;
  }
  function stylesRow() {
    const cards = STYLE_ORDER.filter((c) => catCount(c) > 0).map(styleCard).join('');
    return cards ? `<section class="stysec"><div class="sechead"><div><div class="kick2">Entdecken</div><h2 class="sec">Styles &amp; Kategorien</h2></div><a class="btn ghost" href="#/kat">Alle ansehen →</a></div>
      <div class="scroll styrow">${cards}</div></section>` : '';
  }

  function catsPage() {
    const extra = [['#/neu', 'Neu heute', catImg('shoes')], ['#/beliebt', 'Deals & Beliebt', catImg('jackets')], ['#/merkliste', 'Merkliste', catImg('hoodies')]];
    const cf = crFinds();
    if (cf) { if (cf.items.length) extra.push(['#/k/mine', cf.title, cf.c.img ? S.base + cf.c.img : catImg('mine')]); }
    else if (ALL.some((p) => p.mine)) extra.push(['#/k/mine', 'Damons Orders', catImg('mine')]);
    return `<div class="listhead"><a class="btn ghost" href="#/">← Zurück</a><h1>Kategorien</h1></div>
      <div style="margin-top:20px">${catBanners()}</div>
      <h2 class="sec" style="margin-top:32px">Mehr entdecken</h2>
      <div class="cbgrid">${extra.map(([h, n, im]) => `<a class="cb" href="${h}" style="--bg:url('${im}')"><b>${esc(n)}</b><i>→</i></a>`).join('')}
        <label class="cb cam"><input type="file" accept="image/*" data-imgsearch hidden><b>Mit Foto suchen</b><small>Screenshot hochladen</small><i>→</i></label></div>`;
  }
  function tabbar() {
    const r = location.hash.slice(2);
    const ic = {
      home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
      kat: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
      deals: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
      merk: '<path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z"/>'
    };
    const t = [['home', 'Home', '#/', r === '' || r === '/'], ['kat', 'Kategorien', '#/kat', r === 'kat' || r.startsWith('k/')], ['deals', 'Deals', '#/beliebt', r === 'beliebt'], ['merk', 'Merkliste', '#/merkliste', r === 'merkliste']];
    return `<nav class="tabbar" aria-label="Navigation">${t.map(([k, n, h, on]) => `<a href="${h}" class="${on ? 'on' : ''}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">${ic[k]}</svg><b>${n}</b>${k === 'merk' ? '<i data-merkcount>' + (MERK.length || '') + '</i>' : ''}</a>`).join('')}</nav>`;
  }

  // ---------- Finds der Creator-Seite (statt "Damons Orders") ----------
  // eigene Picks zuerst, dann eine feste Zufallsauswahl: Creatorinnen nur Women, Creator nur Herren-Kategorien
  const MEN = ['jackets', 'hoodies', 'tees', 'pants', 'shorts', 'shoes', 'acc', 'archive', 'oldmoney'];
  let CF;
  const gen = (n) => (/[sxzß]$/i.test(n) ? n + '’' : n + 's');
  function crFinds() {
    if (CF !== undefined) return CF;
    const c = S.creator && S.creator.slug !== 'damon' && CREATORS.find((x) => x.slug === S.creator.slug);
    if (!c) return (CF = null);
    let h = 7; for (const ch of c.slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
    const pool = U(ALL.filter((p) => (c.g === 'w' ? p.category === 'women' : MEN.includes(p.category)) && usd(p) > 0)).sort((a, b) => (a.id < b.id ? -1 : 1));
    const key = c.g === 'w' ? (p) => p.sub || 'Sonstiges' : (p) => p.category;
    const groups = {}; pool.forEach((p) => (groups[key(p)] = groups[key(p)] || []).push(p));
    const lists = Object.keys(groups).sort().map((k) => { const l = groups[k]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; });
    const own = ALL.filter((p) => p.by === c.slug);   // eigene Finds (creator-finds/<slug>.txt) ganz vorne
    const out = U([...own, ...(c.picks || []).map((id) => BYID.get(id)).filter(Boolean)]);
    const seen = new Set(out.map((p) => p.id));
    const max = Math.max(60, out.length + 40);
    for (let i = 0; out.length < max && lists.some((l) => i < l.length); i++) lists.forEach((l) => { const p = l[i]; if (p && out.length < max && !seen.has(p.id)) { seen.add(p.id); out.push(p); } });
    return (CF = { c, title: gen(c.name) + ' Finds', items: out, group: c.g === 'w' ? key : (p) => CAT[p.category] || 'Sonstiges' });
  }
  function crTile(f) {
    const bg = f.c.img ? ` style="--bg:url('${S.base}${esc(f.c.img)}')"` : '';
    return `<a class="tile${bg ? ' pic' : ''}" href="#/k/mine"${bg}><strong>${esc(f.title)}</strong><small>${f.items.length} Produkte, ausgesucht von ${esc(f.c.name)}</small><span>Alle ansehen</span></a>`;
  }

  function newestDay() { return ALL.reduce((m, p) => (p.firstSeen > m ? p.firstSeen : m), ''); }

  function creatorBlock() {
    const c = CREATORS.find((x) => x.slug === (S.creator && S.creator.slug));
    if (!c) return '';
    const picks = (c.picks || []).map((id) => BYID.get(id)).filter(Boolean);
    const outs = OUTFITS.filter((o) => (c.outfits || []).includes(o.id));
    return `<section class="creator"><div class="top"><div>${c.img ? `<img class="cav" src="${S.base}${esc(c.img)}" alt="">` : ''}<div class="kicker">Finds von</div><h2>${esc(c.name)}</h2>
        ${c.bio ? `<p class="muted">${esc(c.bio)}</p>` : ''}</div>
        <div class="ccode"><small>Dein Code bei ${S.agent}</small><b>${esc(CODE)}</b><a class="btn" href="${esc(SIGNUP)}" target="_blank" rel="noopener">Mit Code registrieren →</a>
        ${c.tiktok ? `<a class="btn ghost" href="${esc(c.tiktok)}" target="_blank" rel="noopener">TikTok</a>` : ''}</div></div>
      ${picks.length ? `<h3 class="sub">${esc(c.name)}s Picks</h3><div class="grid">${picks.map((p) => card(p)).join('')}</div>` : ''}
      ${outs.length ? `<h3 class="sub">${esc(c.name)}s Outfits</h3><div class="ogrid">${outs.map(outfitCard).join('')}</div>` : ''}</section>`;
  }

  const myCreators = () => CREATORS.filter((c) => agentOf(c) === S.linkKey && c.slug);
  const handle = (c) => (c.tiktok || '').replace(/.*@/, '@').replace(/\/.*$/, '') || c.name;
  function creatorCard(c) {
    return `<a class="crc" href="${S.pages || S.base}${esc(c.slug)}/"><span class="av"${c.img ? ` style="background-image:url('${S.base}${esc(c.img)}')"` : ''}>${c.img ? '' : esc(c.name[0])}</span>
      <b>${esc(handle(c))}</b><i>Profil ansehen</i></a>`;
  }
  function creatorsRow() {
    const cs = myCreators(); if (!cs.length) return '';
    return `<section><div class="sechead"><h2 class="sec">Creator, die hier jeden Tag shoppen</h2><a class="btn ghost" href="#/creator">Alle ansehen →</a></div>
      <div class="scroll crow">${cs.map(creatorCard).join('')}</div></section>`;
  }
  function creatorsPage() {
    return `<div class="listhead"><a class="btn ghost" href="#/">← Zurück</a><h1>Creator, die hier jeden Tag shoppen</h1>
      <div class="muted">Sie finden ihre Pieces genau hier – klick aufs Profil und shop wie sie.</div></div>
      <div class="crgrid" style="margin-top:20px">${myCreators().map(creatorCard).join('')}</div>`;
  }

  function home() {
    const women = ALL.filter((p) => p.category === 'women');
    const subs = ['Alle', ...new Set(women.map((p) => p.sub).filter(Boolean))];
    const wl = U(wsub === 'Alle' ? women : women.filter((p) => p.sub === wsub)).slice(0, 12);
    const day = newestDay();
    const today = U(ALL.filter((p) => p.firstSeen === day));
    const fresh = U([...ALL].sort((a, b) => (b.firstSeen || '').localeCompare(a.firstSeen || ''))).slice(0, 14);
    const pop = POPULAR.map((id) => BYID.get(id)).filter(Boolean).slice(0, 14);
    const mine = U(ALL.filter((p) => p.mine));
    const cf = crFinds();
    const rows = ORDER.filter((c) => c !== 'women' && c !== 'outfits').map((c) => [c, U(ALL.filter((p) => p.category === c))]).filter(([, l]) => l.length);
    const catRow = (c, l) => `<section><div class="sechead"><div><div class="kick2">Kategorie</div><h2 class="sec">${esc(CAT[c] || c)}</h2></div><a class="btn ghost" href="#/k/${c}">Alle ${l.length} ansehen →</a></div>
      <div class="scroll">${l.slice(0, 14).map((p) => card(p)).join('')}</div></section>`;
    return `${S.creator ? creatorBlock() : `${slider()}`}
    ${stylesRow()}
    ${today.length ? `<section id="finds"><div class="sechead"><div><div class="kick2">Frisch reingekommen</div><h2 class="sec">Neu heute</h2></div><a class="btn ghost" href="#/neu">Alle ${today.length} ansehen →</a></div>
      <div class="scroll">${today.slice(0, 14).map((p) => card(p, true)).join('')}</div></section>` : `<section id="finds"><div class="sechead"><div><div class="kick2">Frisch reingekommen</div><h2 class="sec">Neu</h2></div></div><div class="scroll">${fresh.map((p) => card(p, true)).join('')}</div></section>`}
    ${pop.length ? `<section><div class="sechead"><div><div class="kick2">Am meisten geklickt</div><h2 class="sec">Beliebt</h2></div><a class="btn ghost" href="#/beliebt">Alle ansehen →</a></div><div class="scroll">${pop.map((p) => card(p)).join('')}</div></section>` : ''}
    ${S.creator ? '' : creatorsRow()}
    ${cf ? (cf.items.length ? `<section class="row">${crTile(cf)}
      <div class="scroll">${cf.items.slice(0, 14).map((p) => card(p)).join('')}</div></section>` : '') : mine.length ? catRow('mine', mine) : ''}
    ${OUTFITS.length ? `<section><div class="sechead"><div><div class="kick2">Komplette Looks</div><h2 class="sec">Outfits</h2></div><a class="btn ghost" href="#/k/outfits">Alle Outfits →</a></div>
      <div class="ogrid">${OUTFITS.slice(0, 4).map(outfitCard).join('')}</div></section>` : ''}
    ${women.length ? catRow('women', wl.length ? U(women) : women) : ''}
    ${rows.map(([c, l]) => catRow(c, l)).join('')}`;
  }

  function list(title, items, groups, extra) {
    items = U(items);
    const g = groups ? ['Alle', ...Object.entries(items.reduce((m, p) => ((m[groups(p)] = (m[groups(p)] || 0) + 1), m), {})).sort((a, b) => (a[0] === OTHER) - (b[0] === OTHER) || b[1] - a[1]).map(([k]) => k)] : [];
    const filtered = groups && gsub !== 'Alle' ? items.filter((p) => groups(p) === gsub) : items;
    return `<div class="listhead"><a class="btn ghost" href="#/">← Zurück</a><h1>${esc(title)}</h1>
      <div class="muted">${filtered.length} Produkte</div>${extra || ''}</div>
      ${g.length > 2 ? `<div class="subs" style="padding:16px 0 0">${g.slice(0, 30).map((s) => `<button class="chip ${s === gsub ? 'on' : ''}" data-gsub="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      <div class="grid" style="margin-top:20px">${filtered.slice(0, shown).map((p) => card(p)).join('')}</div>
      ${filtered.length > shown ? '<div class="more"><button class="btn" data-more>Mehr laden</button></div>' : ''}
      ${filtered.length ? '' : '<div class="empty">Nichts gefunden. Probier einen anderen Begriff.</div>'}`;
  }

  function outfitsPage() {
    return `<div class="listhead"><a class="btn ghost" href="#/">← Zurück</a><h1>Outfits</h1>
      <div class="muted">${OUTFITS.length} komplette Looks – jedes Teil direkt über ${S.agent} bestellbar</div></div>
      <div class="ogrid" style="margin-top:20px">${OUTFITS.map(outfitCard).join('')}</div>`;
  }

  function outfitPage(id) {
    const o = OUTFITS.find((x) => x.id === id);
    if (!o) return outfitsPage();
    const items = o.items.map((i) => BYID.get(i)).filter(Boolean);
    const total = items.reduce((s, p) => s + usd(p), 0);
    return `<div class="listhead"><a class="btn ghost" href="#/k/outfits">← Alle Outfits</a><h1>${esc(o.title)}</h1>
      <div class="muted">${esc(o.desc || '')} · ${items.length} Teile · komplett ca. $${total.toFixed(2)} Shoppreis</div>
      <div class="acts" style="margin-top:14px"><button class="btn" data-merkall="${esc(o.items.join(','))}">♥ Ganzes Outfit merken</button></div></div>
      <div class="grid" style="margin-top:20px">${items.map((p) => card(p)).join('')}</div>`;
  }

  function merkPage() {
    const items = MERK.map((id) => BYID.get(id)).filter(Boolean);
    const total = items.reduce((s, p) => s + usd(p), 0);
    const extra = items.length ? `<p class="muted" style="margin-top:8px">Zusammen ca. <b style="color:var(--accent)">$${total.toFixed(2)}</b> Shoppreis. Tipp: Öffne jedes Teil und leg es bei ${S.agent} in den Warenkorb – dann schickst du alles in einem Paket.</p>
      <div class="acts" style="margin-top:10px"><button class="btn ghost" data-merkclear>Merkliste leeren</button></div>` : '';
    if (!items.length) return `<div class="listhead"><a class="btn ghost" href="#/">← Zurück</a><h1>Merkliste</h1></div>
      <div class="empty" style="margin-top:20px">Noch nichts gemerkt. Tipp aufs Herz bei einem Produkt, dann landet es hier.</div>`;
    return list('Merkliste', items, null, extra);
  }

  // ---------- Bildersuche (läuft komplett im Browser) ----------
  const IS = { state: '', preview: '', hits: [] };
  let model = null, emb = null;
  function imgView() {
    const lit = `<a class="btn ghost" href="https://litbuy.com/?inviteCode=${esc((CR && CR.invite) || 'DAMON')}" target="_blank" rel="noopener">Bei Litbuy mit Foto suchen</a>`;
    const top = `<div class="listhead"><a class="btn ghost" href="#/">← Zurück</a><h1>Bildersuche</h1></div>
      <div class="ishead">${IS.preview ? `<img src="${IS.preview}" alt="Dein Foto">` : ''}<div>
        <p class="muted">${IS.state === 'busy' ? 'Suche ähnliche Produkte …' : IS.state === 'load' ? 'Bilderkennung wird geladen (nur beim ersten Mal, ca. 12 MB) …' : IS.state === 'err' ? 'Das hat nicht geklappt. Versuch ein anderes Foto.' : IS.hits.length ? 'Die ähnlichsten Produkte zu deinem Foto:' : 'Lade ein Foto hoch – z. B. einen Screenshot aus TikTok.'}</p>
        <div class="acts"><label class="btn">Anderes Foto<input type="file" accept="image/*" data-imgsearch hidden></label>${lit}</div></div></div>`;
    return top + `<div class="grid" style="margin-top:20px">${IS.hits.map((p) => card(p)).join('')}</div>`;
  }
  async function imgSearch(file) {
    if (!file) return;
    IS.preview = URL.createObjectURL(file); IS.hits = []; IS.state = model ? 'busy' : 'load';
    if (location.hash !== '#/bild') location.hash = '#/bild'; else render();
    try {
      if (!model) {
        const T = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1');
        const [proc, vis, ids, bin] = await Promise.all([
          T.AutoProcessor.from_pretrained('Xenova/mobileclip_s0'),
          T.CLIPVisionModelWithProjection.from_pretrained('Xenova/mobileclip_s0', { dtype: 'q8' }),
          fetch(S.base + 'data/emb-ids.json').then((r) => r.json()),
          fetch(S.base + 'data/emb.bin').then((r) => r.arrayBuffer())
        ]);
        model = { T, proc, vis }; emb = { ids, v: new Int8Array(bin) };
        IS.state = 'busy'; render();
      }
      const img = await model.T.RawImage.fromBlob(file);
      const { image_embeds } = await model.vis(await model.proc(img));
      const q = image_embeds.normalize(2, -1).data;
      const D = emb.ids.dim, byImg = new Map();
      emb.ids.keys.forEach((k, i) => { let s = 0; for (let j = 0, o = i * D; j < D; j++) s += q[j] * emb.v[o + j]; byImg.set(k, s); });
      const best = [...byImg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60);
      const seen = new Set();
      IS.hits = best.map(([k]) => ALL.find((p) => p.img === k)).filter((p) => p && !seen.has(p[S.linkKey]) && seen.add(p[S.linkKey])).slice(0, 48);
      IS.state = 'done';
    } catch (e) { console.error(e); IS.state = 'err'; }
    if (location.hash === '#/bild') render();
  }
  document.addEventListener('change', (e) => { if (e.target.matches('[data-imgsearch]')) imgSearch(e.target.files[0]); });

  function render() {
    const r = location.hash.slice(2);
    let body;
    if (r === 'k/outfits') body = outfitsPage();
    else if (r.startsWith('o/')) body = outfitPage(decodeURIComponent(r.slice(2)));
    else if (r.startsWith('k/')) {
      const c = r.slice(2);
      body = c === 'mine' && crFinds() ? list(crFinds().title, crFinds().items, crFinds().group) : c === 'mine' ? list('Damons Orders', ALL.filter((p) => p.mine), (p) => CAT[p.category] || 'Sonstiges') : list(CAT[c] || c, ALL.filter((p) => p.category === c), c === 'women' || c === 'archive' || c === 'oldmoney' ? (p) => p.sub || 'Sonstiges' : group);
    } else if (r === 'neu') {
      const day = newestDay();
      const d = day ? new Date(day + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }) : '';
      body = list('Neu heute', ALL.filter((p) => p.firstSeen === day), (p) => CAT[p.category] || 'Sonstiges', d ? `<div class="muted">Neu reingekommen am ${d}</div>` : '');
    } else if (r === 'beliebt') {
      const pop = POPULAR.map((id) => BYID.get(id)).filter(Boolean);
      body = list('Deals & Beliebt', pop.length ? pop : ALL.filter((p) => p.priceUsd).sort((a, b) => a.priceUsd - b.priceUsd).slice(0, 200), (p) => CAT[p.category] || 'Sonstiges');
    } else if (r === 'merkliste') body = merkPage();
    else if (r.startsWith('suche/')) {
      const q = decodeURIComponent(r.slice(6)).toLowerCase().trim();
      const words = q.split(/\s+/).filter(Boolean);
      body = list('Suche: ' + q, ALL.filter((p) => words.every((w) => (p.name + ' ' + (p.sub || '') + ' ' + p.seller + ' ' + (p.brand || '') + ' ' + brandOf(p)).toLowerCase().includes(w))));
    } else if (r === 'creator') {
      body = creatorsPage();
    } else if (r === 'kat') {
      body = catsPage();
    } else if (r === 'bild') {
      body = imgView();
    } else body = home();
    app.innerHTML = head() + `<main><div class="wrap">${body}</div></main>
      <footer><div class="wrap"><div><div class="logo"><span>${S.agent} <b>Best Finds</b></span></div>
      <p class="muted">Wir finden die Looks, du bestellst über ${S.agent}.</p></div>
      <nav><a href="${esc(S.discord || '#')}">Discord</a><a href="${esc(S.tiktok || '#')}">TikTok</a><a href="${S.base}impressum.html">Impressum</a><a href="${S.base}datenschutz.html">Datenschutz</a></nav></div></footer>${tabbar()}`;
  }

  function refreshMerk() {
    document.querySelectorAll('[data-merkcount]').forEach((el) => { el.textContent = MERK.length || ''; });
    document.querySelectorAll('[data-merk]').forEach((b) => { const on = isMerk(b.dataset.merk); b.classList.toggle('on', on); b.innerHTML = heart(on); });
  }

  window.addEventListener('hashchange', () => { shown = PAGE; gsub = 'Alle'; render(); window.scrollTo(0, 0); });
  app.addEventListener('click', (e) => {
    const m = e.target.closest('[data-merk]');
    if (m) { e.preventDefault(); e.stopPropagation(); toggleMerk(m.dataset.merk); if (location.hash === '#/merkliste') { const y = window.scrollY; render(); window.scrollTo(0, y); } else refreshMerk(); return; }
    const sz = e.target.closest('[data-size]');
    if (sz) { e.preventDefault(); e.stopPropagation(); openSize(sz.dataset.size); return; }
    const all = e.target.closest('[data-merkall]');
    if (all) { all.dataset.merkall.split(',').forEach((id) => { if (!isMerk(id)) toggleMerk(id); }); refreshMerk(); all.textContent = '♥ Gemerkt'; return; }
    if (e.target.closest('[data-merkclear]')) { MERK = []; store.set('bf-merk', MERK); render(); return; }
    const c = e.target.closest('a.card[data-id]');
    if (c) { track(c.dataset.id); return; }
    const t = e.target.closest('[data-wsub],[data-gsub],[data-more]');
    if (!t) return;
    if (t.dataset.wsub) wsub = t.dataset.wsub;
    if (t.dataset.gsub) { gsub = t.dataset.gsub; shown = PAGE; }
    if (t.hasAttribute('data-more')) shown += PAGE;
    const y = window.scrollY; render(); window.scrollTo(0, y);
  });

  const opt = (f) => fetch(S.base + 'data/' + f, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  Promise.all([fetch(S.base + 'data/products.json', { cache: 'no-cache' }).then((r) => r.json()), opt('outfits.json'), opt('creators.json'), opt('popular.json')]).then(([d, o, c, pop]) => {
    // Ausblenden: Produkte ohne Bild, ohne Preis/Platzhalter (hide), beim Verkäufer gelöschte, und auf der Litbuy-Seite die von Litbuy gesperrten
    ALL = (d.products || []).filter((p) => p.img && !p.hide && p.lb !== 'weg' && !(S.linkKey === 'litbuy' && p.lb === 'gesperrt'));
    ALL.forEach((p) => BYID.set(p.id, p));
    OUTFITS = (o || []).filter((x) => x.items.some((id) => BYID.has(id)));
    CREATORS = c || [];
    POPULAR = Array.isArray(pop) ? pop : (pop.ids || []);
    render();
  })
    .catch((e) => { console.error(e); app.innerHTML = '<p style="padding:40px">Produkte konnten nicht geladen werden.</p>'; });
})();
