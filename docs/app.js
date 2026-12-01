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
        <span aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B0B0C" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span></form>
      <a class="btn" href="${esc(S.signup)}" target="_blank" rel="noopener">Registrieren</a>
    </div><nav class="cats" aria-label="Kategorien">
      ${cats.map((c) => `<a class="chip ${route === 'k/' + c ? 'on' : c === 'women' ? 'hl' : ''}" href="#/k/${c}">${CAT[c]}</a>`).join('')}
    </nav></div></header>`;
  }

  function home() {
    const women = ALL.filter((p) => p.category === 'women');
    const subs = ['Alle', ...new Set(women.map((p) => p.sub).filter(Boolean))];
    const wl = (wsub === 'Alle' ? women : women.filter((p) => p.sub === wsub)).slice(0, 12);
    const fresh = [...ALL].filter((p) => p.img).sort((a, b) => (b.firstSeen || '').localeCompare(a.firstSeen || '')).slice(0, 14);
    const mine = ALL.filter((p) => p.mine && p.img);
    const rows = ORDER.filter((c) => c !== 'women').map((c) => [c, ALL.filter((p) => p.category === c)]).filter(([, l]) => l.length);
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
    const g = groups ? ['Alle', ...Object.entries(items.reduce((m, p) => ((m[groups(p)] = (m[groups(p)] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map(([k]) => k)] : [];
    const filtered = groups && gsub !== 'Alle' ? items.filter((p) => groups(p) === gsub) : items;
    return `<div class="listhead"><a class="btn ghost" href="#/">← Zurück</a><h1>${esc(title)}</h1>
      <div class="muted">${filtered.length} Produkte</div></div>
      ${g.length > 2 ? `<div class="subs" style="padding:16px 0 0">${g.slice(0, 30).map((s) => `<button class="chip ${s === gsub ? 'on' : ''}" data-gsub="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      <div class="grid" style="margin-top:20px">${filtered.slice(0, shown).map((p) => card(p)).join('')}</div>
      ${filtered.length > shown ? '<div class="more"><button class="btn" data-more>Mehr laden</button></div>' : ''}
      ${filtered.length ? '' : '<div class="empty">Nichts gefunden. Probier einen anderen Begriff.</div>'}`;
  }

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

  fetch(S.base + 'data/products.json').then((r) => r.json()).then((d) => { ALL = d.products || []; render(); })
    .catch(() => { app.innerHTML = '<p style="padding:40px">Produkte konnten nicht geladen werden.</p>'; });
})();
