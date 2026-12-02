// Litbuy / USFans Best Finds – liest data/products.json und baut die Seite.
// Einstellungen kommen aus window.SITE (siehe index.html).
(function () {
  const S = Object.assign({ agent: 'Litbuy', accent: '#FFD21F', base: './', code: 'DAMON', signup: '#', linkKey: 'litbuy' }, window.SITE || {});
  document.documentElement.style.setProperty('--accent', S.accent);
  const CAT = { women: 'Women', shoes: 'Schuhe', jackets: 'Jacken', hoodies: 'Hoodies', pants: 'Hosen', tees: 'T-Shirts', acc: 'Caps & Accessoires', other: 'Sonstiges' };
  const ORDER = ['women', 'shoes', 'jackets', 'hoodies', 'tees', 'pants', 'acc', 'other'];
  const PAGE = 48;
  const app = document.getElementById('app');
  let ALL = [], shown = PAGE, wsub = 'Alle', gsub = 'Alle';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Angezeigter Preis: Originalpreis beim Verkäufer (Weidian/Taobao/1688) in ¥, zum echten Kurs in $ umgerechnet
  const CNY_USD = 0.15;   // Mittelkurs Nov. 2026
  const cnyOf = (p) => p.priceCny || (p.priceUsd ? p.priceUsd / 0.177 : null);   // Litbuy rechnet ca. 0,177 $/¥
  const price = (p) => { const c = cnyOf(p); return c ? '$' + (c * CNY_USD).toFixed(2) + ' <small class="shop">Shoppreis ¥' + Math.round(c) + '</small>' : (p.priceEur ? 'ca. ' + p.priceEur + ' €' : ''); };
  const group = (p) => { const m = p.name.match(/Air Jordan \d+/i); return m ? m[0] : (p.brand || p.sub || p.seller); };
  // Gleiches Produkt (gleicher Link) nur einmal zeigen – z. B. wenn es in mehreren Sheet-Abschnitten steht
  const U = (arr) => { const seen = new Set(); return arr.filter((p) => { const k = p[S.linkKey]; if (seen.has(k)) return false; seen.add(k); return true; }); };
  const isNew = (p) => p.firstSeen && (Date.now() - new Date(p.firstSeen)) / 864e5 < 7;

  function card(p, badge) {
    const img = p.img ? `<img loading="lazy" src="${S.base}${esc(p.img)}" alt="${esc(p.name)}">` : 'Kein Bild';
    return `<a class="card" href="${esc(p[S.linkKey])}" target="_blank" rel="noopener">
      <span class="im">${img}${badge && isNew(p) ? '<span class="new">NEU</span>' : ''}</span>
      <span class="tx"><b>${esc(p.name)}</b><small>${esc(p.sub || p.seller)}</small><em>${price(p)}</em></span></a>`;
  }

  function head() {
    const cats = ORDER.filter((c) => ALL.some((p) => p.category === c));
    const route = location.hash.slice(2);
    return `<div class="bar">★ Jetzt über ${S.agent} registrieren · Code ${S.code} für deinen Rabatt ★</div>
    <header><div class="wrap"><div class="head">
      <a class="logo" href="#/"><i>${S.agent[0]}</i><span>${S.agent} <b>Best Finds</b></span></a>
      <form class="search" onsubmit="location.hash='#/suche/'+encodeURIComponent(this.q.value);return false">
        <input name="q" type="search" placeholder="Produkte oder Marken suchen" aria-label="Suchen" value="${esc(decodeURIComponent((route.match(/^suche\/(.*)/) || [])[1] || ''))}">
        <label class="cam" title="Mit Foto suchen" aria-label="Mit Foto suchen"><input type="file" accept="image/*" data-imgsearch hidden>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></label>
        <span aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B0B0C" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span></form>
      <a class="btn" href="${esc(S.signup)}" target="_blank" rel="noopener">Registrieren</a>
    </div><nav class="cats" aria-label="Kategorien">
      ${cats.map((c) => `<a class="chip ${route === 'k/' + c ? 'on' : c === 'women' ? 'hl' : ''}" href="#/k/${c}">${CAT[c]}</a>`).join('')}
    </nav></div></header>`;
  }

  function home() {
    const women = ALL.filter((p) => p.category === 'women');
    const subs = ['Alle', ...new Set(women.map((p) => p.sub).filter(Boolean))];
    const wl = U(wsub === 'Alle' ? women : women.filter((p) => p.sub === wsub)).slice(0, 12);
    const fresh = U([...ALL].filter((p) => p.img).sort((a, b) => (b.firstSeen || '').localeCompare(a.firstSeen || ''))).slice(0, 14);
    const mine = U(ALL.filter((p) => p.mine && p.img));
    const rows = ORDER.filter((c) => c !== 'women').map((c) => [c, U(ALL.filter((p) => p.category === c))]).filter(([, l]) => l.length);
    return `<div class="hero"><div class="kicker">${S.agent} Best Finds</div>
      <h1>Die besten Finds.<br>Direkt über ${S.agent}.</h1>
      <p>Alle Finds unserer Creator an einem Ort. Aussuchen, über ${S.agent} bestellen, nach Deutschland liefern lassen.</p>
      <div class="acts"><a class="btn" href="${esc(S.signup)}" target="_blank" rel="noopener">Jetzt registrieren →</a><a class="btn ghost" href="#finds">Finds ansehen</a></div></div>
    ${women.length ? `<section class="women"><div class="top"><div><div class="kicker">Für sie</div><h2>Women</h2>
      <p class="muted">${women.length} Finds: Taschen, Schuhe, Schmuck, Jacken und mehr.</p></div>
      <a class="btn" href="#/k/women">Alle ansehen →</a></div>
      <div class="subs">${subs.map((s) => `<button class="chip ${s === wsub ? 'on' : ''}" data-wsub="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div class="grid">${wl.map((p) => card(p)).join('')}</div></section>` : ''}
    ${mine.length ? `<section class="row"><a class="tile" href="#/k/mine"><strong>Damons Orders</strong><small>${mine.length} Produkte, selbst bestellt</small><span>Alle ansehen</span></a>
      <div class="scroll">${mine.slice(0, 14).map((p) => card(p)).join('')}</div></section>` : ''}
    <section id="finds"><h2 class="sec">Neu reingekommen</h2><div class="scroll">${fresh.map((p) => card(p, true)).join('')}</div></section>
    ${rows.map(([c, l]) => `<section class="row"><a class="tile" href="#/k/${c}"><strong>${CAT[c]}</strong><small>${l.length} Produkte</small><span>Alle ansehen</span></a>
      <div class="scroll">${l.filter((p) => p.img).slice(0, 14).map((p) => card(p)).join('')}</div></section>`).join('')}`;
  }

  function list(title, items, groups) {
    items = U(items);
    const g = groups ? ['Alle', ...Object.entries(items.reduce((m, p) => ((m[groups(p)] = (m[groups(p)] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map(([k]) => k)] : [];
    const filtered = groups && gsub !== 'Alle' ? items.filter((p) => groups(p) === gsub) : items;
    return `<div class="listhead"><a class="btn ghost" href="#/">← Zurück</a><h1>${esc(title)}</h1>
      <div class="muted">${filtered.length} Produkte</div></div>
      ${g.length > 2 ? `<div class="subs" style="padding:16px 0 0">${g.slice(0, 30).map((s) => `<button class="chip ${s === gsub ? 'on' : ''}" data-gsub="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      <div class="grid" style="margin-top:20px">${filtered.slice(0, shown).map((p) => card(p)).join('')}</div>
      ${filtered.length > shown ? '<div class="more"><button class="btn" data-more>Mehr laden</button></div>' : ''}
      ${filtered.length ? '' : '<div class="empty">Nichts gefunden. Probier einen anderen Begriff.</div>'}`;
  }

  // ---------- Bildersuche (läuft komplett im Browser) ----------
  const IS = { state: '', preview: '', hits: [] };
  let model = null, emb = null;
  function imgView() {
    const lit = `<a class="btn ghost" href="https://litbuy.com/?inviteCode=91IATYBA1" target="_blank" rel="noopener">Bei Litbuy mit Foto suchen</a>`;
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
    if (r.startsWith('k/')) {
      const c = r.slice(2);
      body = c === 'mine' ? list('Damons Orders', ALL.filter((p) => p.mine), (p) => CAT[p.category] || 'Sonstiges') : list(CAT[c] || c, ALL.filter((p) => p.category === c), c === 'women' ? (p) => p.sub || 'Sonstiges' : group);
    } else if (r.startsWith('suche/')) {
      const q = decodeURIComponent(r.slice(6)).toLowerCase().trim();
      const words = q.split(/\s+/).filter(Boolean);
      body = list('Suche: ' + q, ALL.filter((p) => words.every((w) => (p.name + ' ' + (p.sub || '') + ' ' + p.seller + ' ' + (p.brand || '')).toLowerCase().includes(w))));
    } else if (r === 'bild') {
      body = imgView();
    } else body = home();
    app.innerHTML = head() + `<main><div class="wrap">${body}</div></main>
      <footer><div class="wrap"><div><div class="logo"><span>${S.agent} <b>Best Finds</b></span></div>
      <p class="muted">Wir finden die Looks, du bestellst über ${S.agent}.</p></div>
      <nav><a href="${esc(S.discord || '#')}">Discord</a><a href="${esc(S.tiktok || '#')}">TikTok</a><a href="${S.base}impressum.html">Impressum</a><a href="${S.base}datenschutz.html">Datenschutz</a></nav></div></footer>`;
  }

  window.addEventListener('hashchange', () => { shown = PAGE; gsub = 'Alle'; render(); window.scrollTo(0, 0); });
  app.addEventListener('click', (e) => {
    const t = e.target.closest('[data-wsub],[data-gsub],[data-more]');
    if (!t) return;
    if (t.dataset.wsub) wsub = t.dataset.wsub;
    if (t.dataset.gsub) { gsub = t.dataset.gsub; shown = PAGE; }
    if (t.hasAttribute('data-more')) shown += PAGE;
    const y = window.scrollY; render(); window.scrollTo(0, y);
  });

  fetch(S.base + 'data/products.json').then((r) => r.json()).then((d) => {
    // Ausblenden: Produkte ohne Bild, beim Verkäufer gelöschte, und auf der Litbuy-Seite die von Litbuy gesperrten
    ALL = (d.products || []).filter((p) => p.img && p.lb !== 'weg' && !(S.linkKey === 'litbuy' && p.lb === 'gesperrt'));
    render();
  })
    .catch(() => { app.innerHTML = '<p style="padding:40px">Produkte konnten nicht geladen werden.</p>'; });
})();
