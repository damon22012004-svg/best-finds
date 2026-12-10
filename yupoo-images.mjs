// Echte Yupoo-Bilder für Verkäufer, deren Bilder bei Litbuy/Weidian zensiert sind (config.json: "yupooImages": true).
// Holt die Fotos aus dem Yupoo-Album des Verkäufers und nimmt das Foto, das am ehesten das Produkt zeigt –
// keine Größentabellen, Nummern-Kacheln, Logos oder SALE-Banner. Dafür bewertet eine Bilderkennung (CLIP) jedes Foto.
// Läuft nach dem Import als eigene GitHub-Action „Yupoo-Bilder“.  Von Hand:  node yupoo-images.mjs
// Optionen:  --limit=20 (nur N Produkte)   --redo (alle nochmal neu aussuchen)

import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  AutoTokenizer, CLIPTextModelWithProjection, AutoProcessor, CLIPVisionModelWithProjection, RawImage
} from '@huggingface/transformers';
import { parseAlbumPhotos, parseAlbumList } from './import.mjs';
import { postprocess } from './postprocess.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(ROOT, 'docs');
const IMG_DIR = path.join(SITE, 'img');
const OUT = path.join(SITE, 'data', 'products.json');
const CACHE = path.join(ROOT, 'cache.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MODEL = 'Xenova/clip-vit-base-patch32';
const VERSION = 1;                       // hochzählen = alle Bilder werden neu ausgesucht
const MAX_PHOTOS = 10;                   // so viele Fotos pro Album werden angeschaut
const MAX_MINUTES = +(process.env.YUPOO_MINUTES || 200);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (buf) => crypto.createHash('sha1').update(buf).digest('hex');
const args = process.argv.slice(2);
const limit = +((args.find((a) => a.startsWith('--limit=')) || '').split('=')[1] || Infinity);
const redo = args.includes('--redo');

async function get(url, { referer, binary = false, tries = 3 } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, ...(referer ? { Referer: referer } : {}) } });
      if (res.status === 429 || res.status === 567 || res.status >= 500) throw new Error('HTTP ' + res.status);
      if (!res.ok) return null;
      return binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) {
      if (i === tries - 1) { console.warn('  Fehler bei', url, e.message); return null; }
      await sleep(5000 * (i + 1));
    }
  }
}

// ---- Bilderkennung: Produktfoto (gut) gegen Tabelle/Text/Logo/Banner (schlecht) ----
const GOOD = [
  'a photo of a piece of clothing',
  'a photo of a jacket, hoodie, sweater, shirt or pants',
  'a photo of a person wearing clothes',
  'a photo of a bag, cap, belt or accessory',
  'a product photo on a plain background'
];
const BAD = [
  'a size chart table with numbers',
  'a screenshot of text',
  'a number or letters on a plain colored background',
  'a logo or app icon',
  'a sale banner with big text',
  'a close-up of fabric texture',
  'a clothing label or tag close-up'
];

const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const textModel = await CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: 'q8' });
const processor = await AutoProcessor.from_pretrained(MODEL);
const visionModel = await CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: 'q8' });
const LABELS = [...GOOD, ...BAD];
const { text_embeds } = await textModel(tokenizer(LABELS, { padding: true, truncation: true }));
const T = text_embeds.normalize(2, -1).tolist();

// Wahrscheinlichkeit 0..1, dass das Bild ein echtes Produktfoto ist
async function productScore(buf) {
  const png = await sharp(buf).resize(336, 336, { fit: 'contain', background: '#ffffff' }).png().toBuffer();
  const img = await RawImage.fromBlob(new Blob([png]));
  const { image_embeds } = await visionModel(await processor(img));
  const v = image_embeds.normalize(2, -1).tolist()[0];
  const logits = T.map((t) => 100 * t.reduce((s, x, i) => s + x * v[i], 0));
  const m = Math.max(...logits);
  const e = logits.map((l) => Math.exp(l - m));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.slice(0, GOOD.length).reduce((a, b) => a + b, 0) / sum;
}

async function main() {
  const cfg = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
  const sellers = cfg.sellers.filter((s) => s.yupooImages);
  if (!sellers.length) { console.log('Kein Verkäufer mit "yupooImages": true'); return; }
  const cache = JSON.parse(await fs.readFile(CACHE, 'utf8'));
  await fs.mkdir(IMG_DIR, { recursive: true });
  const end = Date.now() + MAX_MINUTES * 60000;

  // Bilder, die schon andere Produkte haben (damit Colorways nicht alle dasselbe Foto bekommen)
  const usedBy = new Map();
  for (const [k, c] of Object.entries(cache)) {
    if (!c || c.skip || !c.img) continue;
    const buf = await fs.readFile(path.join(SITE, c.img)).catch(() => null);
    if (buf) usedBy.set(sha(buf), k);
  }

  const changed = new Map();

  // ---- Bestellungen/Creator-Finds von diesen Verkäufern (Bild kam von Litbuy = oft nur Text-Kachel) ----
  //      Artikelnummer aus dem Titel holen, im Yupoo des Verkäufers suchen, bestes Foto aus dem Album nehmen.
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const sellerOf = (shop) => sellers.find((s) => (s.shopAliases || [s.name]).some((a) => norm(shop).startsWith(norm(a))));
  const codesFrom = (name) => {
    const t = String(name || '').replace(/\(\d+\s*CNY\)/i, '');
    const id = t.match(/Item\s*ID\s*:?\s*([A-Za-z]{0,3}\d{3,})/i);
    if (id) return [id[1]];
    const m = t.match(/\b([A-Za-z]{0,2}\d[A-Za-z0-9]*\d[A-Za-z]{0,2}(?:-\d+[A-Za-z]{0,2})?)\b/);
    if (!m) return [];
    const full = m[1], base = full.split('-')[0];
    return [...new Set([full, base, base.replace(/[A-Za-z]+$/, '')])].filter((x) => /\d{2,}/.test(x));
  };
  const extra = Object.entries(cache).filter(([k, c]) => c && !c.skip && c.shop && c.img && !c.album
    && c.yupooOrder !== VERSION && sellerOf(c.shop) && !sellers.some((s) => k.startsWith(s.name + ':')));
  console.log(`== Yupoo-Bilder für Bestellungen/Creator-Finds: ${extra.length} ==`);
  for (const [k, c] of extra) {
    const s = sellerOf(c.shop);
    const base = s.yupoo.replace(/\/+$/, '') + '/';
    const codes = codesFrom(c.name);
    let album = null;
    for (const code of codes) {
      await sleep(cfg.pauseMs || 1500);
      const html = await get(`${base}search/album?q=${encodeURIComponent(code)}&uid=1`, { referer: base });
      if (!html) continue;
      const digits = code.replace(/\D/g, '');
      const esc = code.replace(/[-]/g, '\\-');
      const re = new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, 'i');
      const list = parseAlbumList(html);
      const hit = list.find((a) => re.test(a.title))
        || list.find((a) => digits.length >= 4 && a.title.replace(/\D+/g, ' ').split(' ').includes(digits));
      if (hit) { album = new URL(`albums/${hit.id}?uid=1`, base).href; break; }
    }
    c.yupooOrder = VERSION;
    if (!album) { console.log(`  kein Album gefunden: ${k} (${c.name})`); continue; }
    await sleep(cfg.pauseMs || 1500);
    const html = await get(album, { referer: base });
    if (!html) { delete c.yupooOrder; continue; }
    let best = null;
    for (const ph of parseAlbumPhotos(html).filter((p) => !(p.w && p.h && (p.w / p.h > 1.6 || p.h / p.w > 2.2))).slice(0, MAX_PHOTOS)) {
      const buf = await get(ph.url.replace(/\/(small|square|thumb|medium)\.(\w+)$/, '/big.$2'), { referer: base, binary: true })
        || await get(ph.url, { referer: base, binary: true });
      if (!buf || buf.length < 5000) continue;
      let small;
      try { small = await sharp(buf).resize(cfg.imageSize, cfg.imageSize, { fit: 'contain', background: '#ffffff' }).jpeg({ quality: 76 }).toBuffer(); } catch { continue; }
      let score = 0;
      try { score = await productScore(buf); } catch (e) { console.warn('  Bilderkennung:', e.message); }
      if (!best || score > best.score) best = { score, small };
      if (score > 0.9) break;
    }
    if (!best || best.score < 0.3) { console.log(`  kein klares Produktfoto: ${k} -> ${album}`); continue; }
    const file = c.img.replace(/^img\//, '').replace(/(-y)?\.jpg$/, '') + '-y.jpg';
    await fs.writeFile(path.join(IMG_DIR, file), best.small);
    const old = c.img;
    c.img = 'img/' + file;
    c.yupooAlbum = album;
    changed.set(k, c.img);
    if (old !== c.img) await fs.unlink(path.join(SITE, old)).catch(() => {});
    console.log(`  ✓ ${k} (${c.name}) -> ${album}`);
  }
  await fs.writeFile(CACHE, JSON.stringify(cache, null, 1));

  const todo = [];
  for (const s of sellers) {
    for (const [k, c] of Object.entries(cache)) {
      if (!k.startsWith(s.name + ':') || !c || c.skip || !c.album) continue;
      if (!redo && c.yupooPick === VERSION) continue;
      todo.push(k);
    }
  }
  console.log(`== Yupoo-Bilder: ${todo.length} Produkte von ${sellers.map((s) => s.name).join(', ')} ==`);

  let n = 0, weak = 0;
  for (const k of todo.slice(0, limit)) {
    if (Date.now() > end) { console.log('Zeit um – Rest kommt beim nächsten Lauf'); break; }
    const c = cache[k];
    const base = new URL(c.album).origin + '/';
    await sleep(cfg.pauseMs || 1500);
    const html = await get(c.album, { referer: base });
    if (!html) continue;   // Yupoo hakt – nächstes Mal nochmal
    const photos = parseAlbumPhotos(html).filter((p) => !(p.w && p.h && (p.w / p.h > 1.6 || p.h / p.w > 2.2)));
    let best = null;
    for (const ph of photos.slice(0, MAX_PHOTOS)) {
      const buf = await get(ph.url.replace(/\/(small|square|thumb|medium)\.(\w+)$/, '/big.$2'), { referer: base, binary: true })
        || await get(ph.url, { referer: base, binary: true });
      if (!buf || buf.length < 5000) continue;
      let small;
      try { small = await sharp(buf).resize(cfg.imageSize, cfg.imageSize, { fit: 'contain', background: '#ffffff' }).jpeg({ quality: 76 }).toBuffer(); } catch { continue; }
      const owner = usedBy.get(sha(small));
      if (owner && owner !== k) continue;   // gleiches Foto hat schon ein anderes Produkt
      let score = 0;
      try { score = await productScore(buf); } catch (e) { console.warn('  Bilderkennung:', e.message); }
      if (!best || score > best.score) best = { score, small };
      if (score > 0.9) break;               // eindeutig ein Produktfoto
    }
    c.yupooPick = VERSION;
    if (!best) continue;
    if (best.score < 0.3) { c.yupooWeak = true; weak++; } else delete c.yupooWeak;
    const file = k.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-y.jpg';
    await fs.writeFile(path.join(IMG_DIR, file), best.small);
    const old = c.img;
    c.img = 'img/' + file;
    usedBy.set(sha(best.small), k);
    changed.set(k, c.img);
    if (old && old !== c.img) await fs.unlink(path.join(SITE, old)).catch(() => {});
    if (++n % 25 === 0) { console.log(`  ${n} Bilder ersetzt`); await fs.writeFile(CACHE, JSON.stringify(cache, null, 1)); }
  }
  await fs.writeFile(CACHE, JSON.stringify(cache, null, 1));

  // products.json direkt nachziehen (sonst erst beim nächsten Import sichtbar)
  const data = JSON.parse(await fs.readFile(OUT, 'utf8'));
  for (const p of data.products) if (changed.has(p.id)) p.img = changed.get(p.id);
  await postprocess(data.products);
  await fs.writeFile(OUT, JSON.stringify(data, null, 1));
  console.log(`Fertig: ${n} Produkte haben jetzt ein Yupoo-Bild (${weak} davon ohne klares Produktfoto im Album)`);
}

main();
