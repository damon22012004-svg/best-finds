// Willkommens-Pop-up: zeigt nur den Agent dieser Seite (Litbuy-Seite → Litbuy, USFans-Seite → USFans). Einmal pro Besucher.
(function () {
  const S = window.SITE || {};
  const ROOT = S.base || './';
  // Creator-Code: von der Creator-Seite oder gespeichert (30 Tage)
  let CR = S.creator || null;
  try { if (!CR) { const k = (S.linkKey || 'litbuy'); const c = JSON.parse(localStorage.getItem('bf-creator-' + k) || 'null'); if (c && Date.now() - c.t < 30 * 864e5 && (c.agent || 'litbuy') === k) CR = c; } } catch (e) {}
  const LB = (CR && CR.code) || 'DAMON', LBI = (CR && CR.invite) || '91IATYBA1', UF = (CR && CR.usfans) || 'DB40';
  const AGENTS = [
    { key: 'litbuy', name: 'Litbuy', color: '#FFD21F', ink: '#0B0B0C', code: LB, site: ROOT,
      signup: 'https://litbuy.com/register?inviteCode=' + LBI, tag: 'Empfohlen',
      perks: ['Code ' + LB + ' für deinen Rabatt', 'Schneller Versand nach Deutschland', 'Alle Finds direkt verlinkt'] },
    { key: 'usfans', name: 'USFans', color: '#4D9FFF', ink: '#FFFFFF', code: UF, site: ROOT + 'usfans/',
      signup: 'https://www.usfans.com/register?ref=' + UF, tag: '',
      perks: ['Code ' + UF + ' für deinen Rabatt', 'Alle Finds direkt verlinkt'] }
  ];
  const here = (S.linkKey || 'litbuy');
  const A = AGENTS.find((x) => x.key === here) || AGENTS[0];   // jede Seite zeigt nur ihren eigenen Agent
  const SEEN = 'bf-welcome-' + here;
  let saved = null;
  try { saved = localStorage.getItem(SEEN); } catch (e) {}

  const css = `
  .ag-back{position:fixed;inset:0;z-index:100;background:rgba(5,5,7,.78);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;animation:agf .2s}
  @keyframes agf{from{opacity:0}to{opacity:1}}
  .ag-box{position:relative;width:min(860px,100%);max-height:calc(100vh - 32px);overflow:auto;background:#0E0E11;border:1px solid #26262B;border-radius:24px;padding:clamp(22px,4vw,40px);color:#F4F4F5;font-family:Inter,system-ui,sans-serif}
  .ag-x{position:absolute;right:16px;top:16px;width:40px;height:40px;border-radius:999px;border:1px solid #2A2A30;background:transparent;color:#C4C4CC;font-size:20px;cursor:pointer}
  .ag-k{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#8A8A93;font-weight:700}
  .ag-h{margin:6px 0 4px;font-family:Archivo,sans-serif;font-weight:900;text-transform:uppercase;font-size:clamp(30px,5vw,46px);line-height:1}
  .ag-p{margin:0 0 24px;color:#A1A1AA}
  .ag-grid{display:grid;grid-template-columns:1.35fr 1fr;gap:16px}
  @media(max-width:700px){.ag-grid{grid-template-columns:1fr}}
  .ag-card{position:relative;display:flex;flex-direction:column;gap:14px;border-radius:20px;padding:24px;background:#141417;border:2px solid #2A2A30;transition:transform .15s,border-color .15s}
  .ag-card:hover{transform:translateY(-2px);border-color:var(--c)}
  .ag-card.big{border-color:var(--c);background:linear-gradient(160deg,color-mix(in srgb,var(--c) 18%,#141417),#141417 60%)}
  .ag-tag{position:absolute;top:-12px;left:20px;background:var(--c);color:var(--i);font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:5px 10px;border-radius:999px}
  .ag-logo{display:flex;align-items:center;gap:12px;font-family:Archivo,sans-serif;font-weight:900;font-style:italic;text-transform:uppercase;font-size:28px}
  .ag-card.big .ag-logo{font-size:40px}
  .ag-logo i{width:48px;height:48px;border-radius:12px;background:var(--c);color:var(--i);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:24px}
  .ag-card.big .ag-logo i{width:60px;height:60px;font-size:30px}
  .ag-ul{margin:0;padding:0;list-style:none;display:grid;gap:6px;color:#C4C4CC;font-size:14px}
  .ag-ul li:before{content:"✓ ";color:var(--c);font-weight:800}
  .ag-code{display:inline-flex;align-self:flex-start;gap:8px;align-items:center;border:1px dashed var(--c);border-radius:10px;padding:8px 12px;font-weight:700;font-size:14px}
  .ag-code b{color:var(--c);letter-spacing:.08em}
  .ag-acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:auto}
  .ag-btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 18px;border-radius:12px;font-weight:800;border:0;cursor:pointer;font:inherit;font-weight:800;text-decoration:none}
  .ag-btn.main{background:var(--c);color:var(--i);flex:1}
  .ag-btn.sec{background:transparent;color:#F4F4F5;border:1px solid #3A3A41}
  .ag-one{width:min(560px,100%)}
  .ag-foot{margin-top:18px;color:#71717A;font-size:13px;text-align:center}
  .ag-switch{position:fixed;right:16px;bottom:16px;z-index:50;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:999px;background:#141417;border:1px solid #2A2A30;color:#F4F4F5;font:600 14px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.4)}
  .ag-deal .ag-k{color:var(--accent);padding-right:44px}
  .ag-deal .ag-h{font-size:clamp(32px,6vw,44px)}
  .ag-offers{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .ag-off{border-radius:16px;padding:16px 12px;text-align:center;background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 22%,#141417),#141417 70%);border:2px solid var(--accent)}
  .ag-off b{display:block;font:900 clamp(32px,6vw,44px)/1 Archivo,sans-serif;color:var(--accent)}
  .ag-off span{display:block;margin-top:6px;font-weight:800;font-size:13px;text-transform:uppercase;letter-spacing:.06em}
  .ag-cpy{display:flex;width:100%;align-items:center;justify-content:space-between;margin-top:12px;border:1px dashed var(--accent);border-radius:12px;padding:10px 12px;background:transparent;color:#F4F4F5;font:700 14px Inter,system-ui,sans-serif;cursor:pointer}
  .ag-cpy b{color:var(--accent);letter-spacing:.1em;font-size:16px}
  .ag-cpy small{color:#8A8A93;font-size:12px}
  .ag-deal .ag-btn{width:100%;margin-top:10px}
  .ag-deal .ag-btn.main{background:var(--accent);color:#0B0B0C;min-height:50px;font-size:16px}
  .ag-switch i{width:10px;height:10px;border-radius:99px;background:var(--accent)}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function card(a, big) {
    return `<div class="ag-card${big ? ' big' : ''}" style="--c:${a.color};--i:${a.ink}">
      ${a.tag ? `<span class="ag-tag">${a.tag}</span>` : ''}
      <div class="ag-logo"><i>${a.name[0]}</i>${a.name}</div>
      <ul class="ag-ul">${a.perks.map((p) => `<li>${p}</li>`).join('')}</ul>
      <div class="ag-code">Code <b>${a.code}</b></div>
      <div class="ag-acts">
        <a class="ag-btn main" href="${a.signup}" target="_blank" rel="noopener" data-pick="${a.key}">Bei ${a.name} registrieren</a>
        <button class="ag-btn sec" data-pick="${a.key}" data-go="1">Finds ansehen</button>
      </div></div>`;
  }

  function open() {
    if (document.querySelector('.ag-back')) return;
    const el = document.createElement('div');
    el.className = 'ag-back';
    el.innerHTML = A.key === 'litbuy' ? `<div class="ag-box ag-one ag-deal" role="dialog" aria-modal="true" aria-label="Rabatte sichern">
      <button class="ag-x" aria-label="Schließen">×</button>
      <div class="ag-k">Willkommen bei ${A.name} Best Finds</div>
      <h2 class="ag-h">Rabatte sichern</h2>
      <p class="ag-p">Kostenlos bei ${A.name} registrieren und direkt sparen.</p>
      <div class="ag-offers"><div class="ag-off"><b>40%</b><span>Off Shipping</span></div><div class="ag-off"><b>$680</b><span>Coupon Codes</span></div></div>
      <button class="ag-cpy" data-copy="${A.code}">Code <b>${A.code}</b><small>tippen zum Kopieren</small></button>
      <a class="ag-btn main" href="${A.signup}" target="_blank" rel="noopener" data-pick="${A.key}">Jetzt registrieren &amp; sichern</a>
      <button class="ag-btn sec" data-pick="${A.key}" data-go="1">Finds ansehen</button>
      <div class="ag-foot">Schon einen Account? Dann einfach „Finds ansehen“.</div></div>` : `<div class="ag-box ag-one" role="dialog" aria-modal="true" aria-label="Willkommen">
      <button class="ag-x" aria-label="Schließen">×</button>
      <div class="ag-k">Willkommen</div>
      <h2 class="ag-h">${A.name} Best Finds</h2>
      <p class="ag-p">Erstell dir kostenlos deinen ${A.name}-Account – danach bestellst du alle Finds hier mit einem Klick.</p>
      ${card(A, true)}
      <div class="ag-foot">Schon einen Account? Dann einfach „Finds ansehen“.</div></div>`;
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    const close = () => { el.remove(); document.body.style.overflow = ''; };
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('.ag-x')) { remember(); close(); return; }
      const cp = e.target.closest('[data-copy]');
      if (cp) { try { navigator.clipboard.writeText(cp.dataset.copy); cp.querySelector('small').textContent = 'Kopiert ✓'; } catch (x) {} return; }
      const b = e.target.closest('[data-pick]'); if (!b) return;
      remember();
      if (b.dataset.go) { e.preventDefault(); close(); } else setTimeout(close, 300);
    });
  }
  function remember() { saved = '1'; try { localStorage.setItem(SEEN, '1'); } catch (e) {} }

  function addSwitch() {
    const b = document.createElement('button');
    b.className = 'ag-switch'; b.innerHTML = A.key === 'litbuy' ? '<i></i>Rabatte sichern' : `<i></i>${A.name}-Account erstellen`;
    b.onclick = open; document.body.appendChild(b);
  }

  const start = () => { addSwitch(); if (!saved || /[?&]welcome/.test(location.search)) open(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.openAgentPicker = open;
})();
