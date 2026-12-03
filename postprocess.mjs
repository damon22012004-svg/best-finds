// Letzter Schritt nach dem Import: Handkorrekturen, Shorts, Platzhalter-Bilder und Produkte ohne Preis.
// Wird von import.mjs aufgerufen. Von Hand:  node postprocess.mjs  (bearbeitet docs/data/products.json direkt)

import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(ROOT, 'docs');
const SHORTS = /\b(shorts|jorts|swim ?trunks|board ?shorts)\b|短裤|五分裤/i;

export async function postprocess(products) {
  // 1) Handkorrekturen aus fixes.json: { "<Produkt-ID>": { category, name, sub, hide } }
  const fixes = JSON.parse(await fs.readFile(path.join(ROOT, 'fixes.json'), 'utf8').catch(() => '{}'));
  let fixCount = 0;
  for (const p of products) {
    delete p.hide;
    if (p.category === 'pants' && SHORTS.test(p.name)) p.category = 'shorts';
    const f = fixes[p.id];
    if (!f) continue;
    fixCount++;
    if (f.category) p.category = f.category;
    if (f.name) p.name = f.name;
    if (f.sub) p.sub = f.sub;
    if (f.hide) p.hide = true;
  }
  console.log(`${fixCount} Handkorrekturen angewendet`);

  // 2) Platzhalter-Bilder: ein Verkäufer nutzt dasselbe Bild ("82L", "通用图" …) für viele verschiedene Produkte
  const byHash = new Map();
  for (const p of products) {
    if (!p.img) continue;
    const buf = await fs.readFile(path.join(SITE, p.img)).catch(() => null);
    if (!buf) continue;
    const h = crypto.createHash('sha1').update(buf).digest('hex');
    if (!byHash.has(h)) byHash.set(h, []);
    byHash.get(h).push(p);
  }
  let ph = 0;
  for (const list of byHash.values()) {
    if (new Set(list.map((p) => p.litbuy)).size < 3) continue;
    for (const p of list) { if (!p.hide) ph++; p.hide = true; }
  }
  console.log(`${ph} Produkte mit Platzhalter-Bild ausgeblendet`);

  // 3) Ohne Preis = gibt es beim Verkäufer nicht (mehr) -> ausblenden
  let np = 0;
  for (const p of products) if (!p.priceUsd && !p.hide) { p.hide = true; np++; }
  console.log(`${np} Produkte ohne Preis ausgeblendet`);

  // 4) Doppelte Produkte (gleicher Shop-Link bei verschiedenen Sellern): das zuerst vorhandene bleibt,
  //    neuere Dubletten werden ausgeblendet. Eigene Bestellungen und Women-Sheet haben Vorrang.
  const prio = (p) => (p.mine ? 0 : p.category === 'women' ? 1 : 2);
  const order = products.map((p, i) => [p, i]).sort((a, b) => prio(a[0]) - prio(b[0]) || (a[0].firstSeen || '9').localeCompare(b[0].firstSeen || '9') || a[1] - b[1]);
  //    Gleicher Link beim selben Seller (Colorways) bleibt drin.
  const owner = new Map(); let dup = 0;
  for (const [p] of order) {
    if (p.hide || !p.litbuy) continue;
    const k = p.litbuy.split('?')[0];
    if (!owner.has(k)) owner.set(k, p.seller);
    else if (owner.get(k) !== p.seller) { p.hide = true; dup++; }
  }
  console.log(`${dup} doppelte Produkte ausgeblendet`);
  return products;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.join(SITE, 'data', 'products.json');
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  await postprocess(data.products);
  await fs.writeFile(file, JSON.stringify(data, null, 1));
  console.log('products.json aktualisiert');
}
