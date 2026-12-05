// Baut die Seiten aus docs/data/creators.json und docs/data/site.json:
//  - Litbuy-Creator:  docs/<slug>/index.html            -> litbuybestfinds.com/<slug>
//  - USFans-Creator:  <USFANS_DIR>/<slug>/index.html     -> usfansbestfinds.com/<slug>
//    (in docs/<slug> und docs/usfans liegt dann nur eine Weiterleitung dorthin)
//  - USFans-Startseite: <USFANS_DIR>/index.html (+ CNAME)
// Auf einer Creator-Seite und danach 30 Tage lang laufen alle Links mit dem Code des Creators.
// Neuer Creator: Eintrag in creators.json ergänzen, dann  node creators.mjs  (läuft auch beim täglichen Import mit).
// USFANS_DIR = Ordner des Repos usfans-best-finds (Standard: ../usfans-best-finds, wird übersprungen, wenn es ihn nicht gibt)

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.join(ROOT, 'docs');
const USFANS_DIR = process.env.USFANS_DIR || path.join(ROOT, '..', 'usfans-best-finds');
const LB_HOST = 'https://litbuybestfinds.com/';
const US_HOST = 'https://usfansbestfinds.com/';
const RESERVED = new Set(['data', 'img', 'usfans']);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const creators = JSON.parse(await fs.readFile(path.join(DOCS, 'data', 'creators.json'), 'utf8'));
const cfg = JSON.parse(await fs.readFile(path.join(DOCS, 'data', 'site.json'), 'utf8').catch(() => '{}'));
const V = cfg.version || Date.now().toString(36);
const DISCORD = 'https://discord.gg/b77dWy5mwv';
const hasUs = await fs.stat(USFANS_DIR).then((s) => s.isDirectory()).catch(() => false);

function page({ title, desc, site, assets }) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noai, noimageai">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@700;900&family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${assets}style.css?v=${V}">
<script>
window.SITE = ${JSON.stringify(site)};
</script>
</head>
<body>
<div id="app"><p style="padding:40px;color:#888">Lädt …</p></div>
<script src="${assets}app.js?v=${V}"></script>
<script src="${assets}welcome.js?v=${V}"></script>
</body>
</html>
`;
}
// Weiterleitung (alte Links bleiben gültig, auch mit #/...)
const redirect = (to) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<link rel="canonical" href="${to}"><meta http-equiv="refresh" content="0; url=${to}">
<script>location.replace(${JSON.stringify(to)} + location.hash)</script></head><body><a href="${to}">Weiter zu ${to}</a></body></html>
`;
const write = async (dir, html) => { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(path.join(dir, 'index.html'), html); };

const usSite = (extra) => Object.assign({
  agent: 'USFans', accent: '#4D9FFF', base: LB_HOST, pages: '/', code: 'DB40', linkKey: 'usfans',
  signup: 'https://www.usfans.com/register?ref=DB40', discord: DISCORD, tiktok: 'https://www.tiktok.com/@damon.be',
  umami: cfg.umamiUsfans || ''
}, extra);

for (const c of creators) {
  const slug = String(c.slug || '').toLowerCase();
  if (!/^[a-z0-9-]{2,30}$/.test(slug) || RESERVED.has(slug)) { console.warn('Ungültiger Slug, übersprungen:', c.slug); continue; }
  if (c.agent === 'usfans') {
    const code = c.usfans || c.code;
    if (hasUs) {
      await write(path.join(USFANS_DIR, slug), page({
        title: `${c.name}s Finds – USFans Best Finds`, desc: `Die Finds von ${c.name} – direkt über USFans bestellen. Code ${code}.`, assets: LB_HOST,
        site: usSite({ code, signup: 'https://www.usfans.com/register?ref=' + code, discord: c.discord || DISCORD, tiktok: c.tiktok || 'https://www.tiktok.com/@damon.be',
          creator: { slug, name: c.name, agent: 'usfans', code, usfans: code } })
      }));
    }
    await write(path.join(DOCS, slug), redirect(US_HOST + slug + '/'));
    console.log('USFans-Creator:', slug);
    continue;
  }
  await write(path.join(DOCS, slug), page({
    title: `${c.name}s Finds – Litbuy Best Finds`, desc: `Die Finds von ${c.name} – direkt über Litbuy bestellen. Code ${c.code}.`, assets: '../',
    site: {
      agent: 'Litbuy', accent: '#FFD21F', base: '../', pages: '../', code: c.code, linkKey: 'litbuy',
      signup: 'https://litbuy.com/register?inviteCode=' + c.invite, discord: c.discord || DISCORD, tiktok: c.tiktok || 'https://www.tiktok.com/@damon.be',
      umami: cfg.umamiLitbuy || '',
      creator: { slug, name: c.name, agent: 'litbuy', code: c.code, invite: c.invite, usfans: c.usfans || '' }
    }
  }));
  console.log('Litbuy-Creator:', slug);
}

// Litbuy-Startseite
await fs.writeFile(path.join(DOCS, 'index.html'), page({
  title: 'Litbuy Best Finds – die besten Finds direkt über Litbuy',
  desc: 'Schuhe, Jacken, Women-Finds und mehr – direkt über Litbuy bestellen. Code DAMON für deinen Rabatt.', assets: '',
  site: { agent: 'Litbuy', accent: '#FFD21F', base: './', pages: './', code: 'DAMON', linkKey: 'litbuy',
    signup: 'https://litbuy.com/register?inviteCode=91IATYBA1', discord: DISCORD, tiktok: 'https://www.tiktok.com/@damon.be', umami: cfg.umamiLitbuy || '' }
}));
// Alte USFans-Adresse -> neue Domain
await write(path.join(DOCS, 'usfans'), redirect(US_HOST));
// USFans-Startseite
if (hasUs) {
  await fs.writeFile(path.join(USFANS_DIR, 'index.html'), page({
    title: 'USFans Best Finds – die besten Finds direkt über USFans',
    desc: 'Schuhe, Jacken, Women-Finds und mehr – direkt über USFans bestellen. Code DB40.', assets: LB_HOST, site: usSite({})
  }));
  await fs.writeFile(path.join(USFANS_DIR, 'CNAME'), 'usfansbestfinds.com\n');
  await fs.copyFile(path.join(DOCS, 'robots.txt'), path.join(USFANS_DIR, 'robots.txt'));
  await fs.writeFile(path.join(USFANS_DIR, '404.html'), redirect(US_HOST));
  await fs.writeFile(path.join(USFANS_DIR, 'README.md'), '# USFans Best Finds\n\nusfansbestfinds.com – wird automatisch aus dem Repo best-finds erzeugt (creators.mjs). Produkte, Bilder und Code kommen von litbuybestfinds.com.\n');
  console.log('USFans-Seite:', USFANS_DIR);
}
