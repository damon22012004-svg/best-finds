// Baut für jeden Creator aus docs/data/creators.json eine eigene Seite: docs/<slug>/index.html
// -> erreichbar unter .../best-finds/<slug>/ (bzw. litbuybestfinds.com/<slug>)
// Auf der Seite und danach 30 Tage lang laufen alle Links mit dem Invite-Code des Creators.
// Neuer Creator: Eintrag in creators.json ergänzen, dann  node creators.mjs  (läuft auch beim täglichen Import mit).

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.join(ROOT, 'docs');
const RESERVED = new Set(['data', 'img', 'usfans']);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const creators = JSON.parse(await fs.readFile(path.join(DOCS, 'data', 'creators.json'), 'utf8'));
for (const c of creators) {
  const slug = String(c.slug || '').toLowerCase();
  if (!/^[a-z0-9-]{2,30}$/.test(slug) || RESERVED.has(slug)) { console.warn('Ungültiger Slug, übersprungen:', c.slug); continue; }
  const site = {
    agent: 'Litbuy', accent: '#FFD21F', base: '../', code: c.code, linkKey: 'litbuy',
    signup: 'https://litbuy.com/register?inviteCode=' + c.invite, discord: c.discord || 'https://discord.gg/b77dWy5mwv', tiktok: c.tiktok || 'https://www.tiktok.com/@damon.be',
    creator: { slug, name: c.name, code: c.code, invite: c.invite, usfans: c.usfans || '' }
  };
  const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.name)}s Finds – Litbuy Best Finds</title>
<meta name="description" content="Die Finds von ${esc(c.name)} – direkt über Litbuy bestellen. Code ${esc(c.code)}.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@700;900&family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../style.css?v=202612031713">
<script>
window.SITE = ${JSON.stringify(site)};
</script>
</head>
<body>
<div id="app"><p style="padding:40px;color:#888">Lädt …</p></div>
<script src="../app.js?v=202612031713"></script>
<script src="../welcome.js?v=202612031713"></script>
</body>
</html>
`;
  await fs.mkdir(path.join(DOCS, slug), { recursive: true });
  await fs.writeFile(path.join(DOCS, slug, 'index.html'), html);
  console.log('Creator-Seite:', slug);
}
