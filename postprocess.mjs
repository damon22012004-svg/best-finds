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
  const prio = (p) => (p.by ? -1 : p.mine ? 0 : p.category === 'women' ? 1 : 2);   // Creator-Finds zuerst
  const order = products.map((p, i) => [p, i]).sort((a, b) => prio(a[0]) - prio(b[0]) || (a[0].firstSeen || '9').localeCompare(b[0].firstSeen || '9') || a[1] - b[1]);
  //    Gleicher Link beim selben Seller (Colorways) bleibt drin.
  const owner = new Map(); let dup = 0;
  const creatorKeys = new Set(products.filter((p) => p.by && p.litbuy).map((p) => p.litbuy.split('?')[0]));
  for (const [p] of order) {
    if (p.hide || !p.litbuy) continue;
    const k = p.litbuy.split('?')[0];
    if (p.mine && creatorKeys.has(k)) continue;   // eigene Orders bleiben, auch wenn ein Creator dasselbe Produkt hat
    if (!owner.has(k)) owner.set(k, p.seller);
    else if (owner.get(k) !== p.seller) { p.hide = true; dup++; }
  }
  console.log(`${dup} doppelte Produkte ausgeblendet`);

  // 5) Gleicher Schuh bei verschiedenen Sellern (anderer Link, aber gleiches Modell) -> nur der zuerst vorhandene bleibt
  const shoeOwner = new Map(); let sdup = 0;
  for (const [p] of order) {
    if (p.hide || p.category !== 'shoes') continue;
    const k = shoeKey(p.name || '');
    if (!k) continue;
    if (!shoeOwner.has(k)) shoeOwner.set(k, p.seller);
    else if (shoeOwner.get(k) !== p.seller) { p.hide = true; sdup++; }
  }
  console.log(`${sdup} gleiche Schuhe anderer Seller ausgeblendet`);
  return products;
}

// Modell-Schlüssel für Schuhe: Style-Code (z. B. DD1391-100) oder Marke/Modell-Wörter ohne Batch-/Versions-Zusätze.
// Liefert '' wenn der Name zu allgemein ist (dann wird nichts zusammengelegt).
const SHOE_MODELS = /\b(jordan|dunk|yeezy|air ?max|air ?force|af1|samba|gazelle|campus|spezial|speedcat|cloud\w*|9060|2002r|1906r|550|990\w*|993|574|b\d{2}|triple ?s|track|runner|cargo|ozweego|forum|superstar|handball|vomero|pegasus|kayano|gel[- ]?\w+|nyc|tabi|loafers?|timberland|ugg|tasman|ultra ?mini|birkenstock|boston|arizona|clogs?|crocs|asics|salomon|xt-?\d+|hoka|bondi|clifton|mb\.?\d+|rick ?owens|geobasket|ramones|balenciaga|prada|louis ?vuitton|lv ?trainer|dior|chanel|gucci|mcqueen|golden ?goose|loro ?piana|maison ?margiela|replicat)\b/i;
const SHOE_STOP = new Set('the a and with for of in men mens women womens unisex new 2025 2026 sneaker sneakers shoe shoes trainer trainers casual sports running low high mid top tops version versions batch edition original quality best stock in-stock spot pure lowest price cheap og ua x'.split(' '));
const SHOE_BRANDS = new Set('rick owens gucci prada dior chanel balenciaga louis vuitton lv nike adidas new balance nb asics salomon hoka ugg timberland maison margiela mm6 golden goose loro piana alexander mcqueen puma on onitsuka tiger converse vans miu birkenstock crocs'.split(' '));
export function shoeKey(name) {
  const n = name.normalize('NFKC');
  const code = n.match(/\b[A-Z]{2}\d{4}-\d{3}\b|\b[A-Z0-9]{6}-\d{3}\b|\b[A-Z]{2}\d{4}\b/);
  if (code) return 'code:' + code[0].toUpperCase();
  if (!SHOE_MODELS.test(n)) return '';
  const t = n.toLowerCase()
    .replace(/[\[【(（][^\]】)）]*[\]】)）]/g, ' ')        // [KO Version], (WZ Batch) usw.
    .replace(/\b(a?j) ?(\d{1,2})\b/g, 'jordan $2').replace(/air jordan/g, 'jordan')
    .replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
    .filter((w) => w && !SHOE_STOP.has(w) && !/^\d{2,3}$/.test(w) && w.length > 1);
  const words = [...new Set(t)].sort();
  if (!words.some((w) => !SHOE_BRANDS.has(w))) return '';   // nur Marke, kein Modell -> nicht zusammenlegen
  return words.length >= 2 ? 'm:' + words.join(' ') : '';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.join(SITE, 'data', 'products.json');
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  await postprocess(data.products);
  await fs.writeFile(file, JSON.stringify(data, null, 1));
  console.log('products.json aktualisiert');
}
