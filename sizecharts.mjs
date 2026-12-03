// Größentabellen: sucht für jedes Kleidungsstück die Größentabelle des Verkäufers (Yupoo-Album bzw.
// Taobao-/Weidian-Beschreibung über Litbuy), speichert das Bild und liest die Maße per Texterkennung aus.
// Ergebnis: docs/data/sizes.json  { "<Produkt-ID>": { img, sizes, chest, waist, length, shoulder } }
// Läuft als eigene GitHub-Action „Größentabellen“ (nach den Yupoo-Bildern). Von Hand:  node sizecharts.mjs --limit=20
// Braucht: sharp, @huggingface/transformers und das Programm tesseract (mit chi_sim).

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { AutoTokenizer, CLIPTextModelWithProjection, AutoProcessor, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';
import { parseSizeChart } from './sizechart-parse.mjs';

const run = promisify(execFile);
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(ROOT, 'docs');
const SC_DIR = path.join(SITE, 'img', 'sc');
const OUT = path.join(SITE, 'data', 'sizes.json');
const CACHE = path.join(ROOT, 'sizecache.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MODEL = 'Xenova/clip-vit-base-patch32';
const VERSION = 3;                         // hochzählen = alles nochmal neu suchen
const MAX_MIN = +(process.env.SC_MINUTES || 200);
const args = process.argv.slice(2);
const limit = +((args.find((a) => a.startsWith('--limit=')) || '').split('=')[1] || Infinity);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Welche Produkte eine Größe brauchen
const CLOTHES = new Set(['jackets', 'hoodies', 'tees', 'pants', 'shorts', 'archive']);
const WOMEN_SUBS = /jacke|sweater|polo|kleid|rock|top|shorts|hoodie|hose|t-shirt/i;
const NO_SIZE = /\b(cap|hat|beanie|belt|bag|wallet|sock|glasses|ring|necklace|bracelet|shoe|sneaker|boot)s?\b|帽|包|袜|皮带|眼镜|鞋|靴/i;
export const needsSize = (p) => (CLOTHES.has(p.category) || (p.category === 'women' && WOMEN_SUBS.test(p.sub || ''))) && !NO_SIZE.test(p.name || '');

async function get(url, { referer, binary = false, tries = 3 } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, ...(referer ? { Referer: referer } : {}) } });
      if (res.status === 429 || res.status === 567 || res.status >= 500) throw new Error('HTTP ' + res.status);
      if (!res.ok) return null;
      return binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) {
      if (i === tries - 1) return null;
      await sleep(4000 * (i + 1));
    }
  }
}

// Alle Fotos eines Yupoo-Albums inkl. Bildtitel (z. B. „size chart“)
function albumPhotos(html) {
  const out = [];
  for (const m of html.matchAll(/<img\b[^>]*data-type="photo"[^>]*>/g)) {
    const t = m[0];
    const src = (t.match(/data-src="([^"]+)"/) || t.match(/data-origin-src="([^"]+)"/) || [])[1];
    if (!src || !/photo\.yupoo\.com/.test(src)) continue;
    const alt = (t.match(/alt="([^"]*)"/) || [])[1] || '';
    out.push({ url: (src.startsWith('//') ? 'https:' + src : src).replace(/\/(small|square|thumb|medium)\.(\w+)$/, '/big.$2'), alt });
  }
  return out;
}

async function descPhotos(litbuyUrl) {
  const m = /\/product\/(\w+)\/([^?]+)/.exec(litbuyUrl || '');
  if (!m) return null;
  const ch = m[1].toLowerCase() === '1688' ? '1688' : m[1].toLowerCase();
  const txt = await get(`https://gateway.litbuy.com/unified-service/catalog-service/profile?channel=${ch}&refresh=0&spuNo=${m[2]}&activityCode=&linkSearch=false`, { tries: 2 });
  if (!txt) return null;
  try {
    const r = JSON.parse(txt).result;
    if (!r) return [];
    const urls = [...(r.description || '').matchAll(/<img[^>]+src=["']([^"']+)["']/g)].map((x) => x[1].replace(/^\/\//, 'https://'));
    return urls.map((url) => ({ url, alt: '' }));
  } catch { return null; }
}

// ---- Bilderkennung: Größentabelle oder nicht? ----
const CHART = ['a size chart table with numbers', 'a table of clothing measurements in centimeters', 'a grid of rows and columns with numbers'];
const OTHER = ['a photo of a piece of clothing', 'a photo of a person wearing clothes', 'a product photo on a plain background',
  'a close-up of fabric texture', 'a clothing label or tag close-up', 'a logo', 'a sale banner with big text', 'a screenshot of a chat message'];
const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const textModel = await CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: 'q8' });
const processor = await AutoProcessor.from_pretrained(MODEL);
const visionModel = await CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: 'q8' });
const { text_embeds } = await textModel(tokenizer([...CHART, ...OTHER], { padding: true, truncation: true }));
const T = text_embeds.normalize(2, -1).tolist();
async function chartScore(buf) {
  const png = await sharp(buf).resize(336, 336, { fit: 'contain', background: '#ffffff' }).png().toBuffer();
  const { image_embeds } = await visionModel(await processor(await RawImage.fromBlob(new Blob([png]))));
  const v = image_embeds.normalize(2, -1).tolist()[0];
  const l = T.map((t) => 100 * t.reduce((s, x, i) => s + x * v[i], 0));
  const m = Math.max(...l), e = l.map((x) => Math.exp(x - m)), sum = e.reduce((a, b) => a + b, 0);
  return e.slice(0, CHART.length).reduce((a, b) => a + b, 0) / sum;
}

// ---- Texterkennung: mehrere Varianten, das beste Ergebnis gewinnt ----
async function ocr(buf) {
  const tmp = path.join(os.tmpdir(), 'sc-' + crypto.randomUUID() + '.png');
  let best = null, ref = null;
  try {
    const meta = await sharp(buf).metadata();
    const w = Math.min(2400, Math.max(1400, meta.width || 0));
    for (const thr of [0, 115, 165]) {
      const img = sharp(buf).flatten({ background: '#ffffff' }).resize({ width: w }).grayscale().normalise();
      await (thr ? img.threshold(thr) : img).png().toFile(tmp);
      for (const psm of ['6', '4']) {
        let out = '';
        try { out = (await run('tesseract', [tmp, '-', '--psm', psm, '-l', 'eng+chi_sim'], { timeout: 60000 })).stdout; } catch { continue; }
        const r = parseSizeChart(out);
        if (r && r.ref && (!ref || r.ref.length > ref.length)) ref = r.ref;
        const score = r ? (r.sizes ? r.sizes.length * 2 : 0) + ['chest', 'waist', 'length', 'shoulder'].filter((k) => r[k]).length * 3 + (r.ref ? r.ref.length * 2 : 0) : 0;
        if (r && (!best || score > best.score)) best = { ...r, score };
      }
    }
  } finally { await fs.unlink(tmp).catch(() => {}); }
  if (best) delete best.score;
  if (ref) best = Object.assign(best || {}, { ref });
  return best;
}

async function main() {
  const data = JSON.parse(await fs.readFile(path.join(SITE, 'data', 'products.json'), 'utf8'));
  const cache = JSON.parse(await fs.readFile(CACHE, 'utf8').catch(() => '{}'));
  await fs.mkdir(SC_DIR, { recursive: true });
  const end = Date.now() + MAX_MIN * 60000;
  const todo = data.products.filter((p) => needsSize(p) && (!cache[p.id] || cache[p.id].v !== VERSION));
  console.log(`== Größentabellen: ${todo.length} Produkte offen (${data.products.filter(needsSize).length} Kleidungsstücke insgesamt) ==`);

  let n = 0, found = 0, parsed = 0;
  for (const p of todo.slice(0, limit)) {
    if (Date.now() > end) { console.log('Zeit um – Rest kommt beim nächsten Lauf'); break; }
    n++;
    let photos, referer;
    if (p.album) {
      referer = new URL(p.album).origin + '/';
      await sleep(1200);
      const html = await get(p.album, { referer });
      if (!html) continue;                       // Yupoo hakt – nächstes Mal
      photos = albumPhotos(html);
    } else {
      photos = await descPhotos(p.litbuy);
      await sleep(400);
      if (!photos) continue;                     // Litbuy hakt – nächstes Mal
    }
    // Reihenfolge: Bilder mit „size/尺码“ im Titel zuerst, dann die letzten, dann der Rest
    const titled = photos.filter((ph) => /size|chart|尺码|尺寸|测量/i.test(ph.alt));
    const order = [...titled, ...photos.slice(-5).reverse(), ...photos].filter((ph, i, a) => a.indexOf(ph) === i).slice(0, 14);
    let best = null;
    for (const ph of order) {
      const buf = await get(ph.url, { referer, binary: true });
      if (!buf || buf.length < 3000) continue;
      let s = 0;
      try { s = await chartScore(buf); } catch { continue; }
      if (titled.includes(ph)) s = Math.max(s, 0.9);
      if (!best || s > best.s) best = { s, buf };
      if (s > 0.85) break;
    }
    const entry = { v: VERSION };
    if (best && best.s >= 0.45) {
      found++;
      const file = crypto.createHash('sha1').update(p.id).digest('hex').slice(0, 16) + '.jpg';
      try {
        await sharp(best.buf).flatten({ background: '#ffffff' }).resize({ width: 720, withoutEnlargement: true }).jpeg({ quality: 72 }).toFile(path.join(SC_DIR, file));
        entry.img = 'img/sc/' + file;
      } catch { /* Bild kaputt */ }
      const r = await ocr(best.buf).catch((e) => { console.warn('  OCR-Fehler:', e.message); return null; });
      if (n <= 40) console.log(`  ${p.id}: Tabelle (${best.s.toFixed(2)}) -> ${r ? JSON.stringify(r) : 'nicht lesbar'}`);
      if (r) { parsed++; Object.assign(entry, r); }
    }
    else if (n <= 40) console.log(`  ${p.id}: keine Tabelle (bestes ${best ? best.s.toFixed(2) : '-'}, ${photos.length} Fotos)`);
    cache[p.id] = entry;
    if (n % 25 === 0) {
      console.log(`  ${n} geprüft · ${found} Tabellen gefunden · ${parsed} ausgelesen`);
      await fs.writeFile(CACHE, JSON.stringify(cache));
    }
  }
  await fs.writeFile(CACHE, JSON.stringify(cache));

  // sizes.json für die Webseite (nur Produkte, die es noch gibt)
  const ids = new Set(data.products.map((p) => p.id));
  const out = {};
  for (const [id, c] of Object.entries(cache)) {
    if (!ids.has(id) || !c.img) continue;
    const { v, ...rest } = c;
    out[id] = rest;
  }
  await fs.writeFile(OUT, JSON.stringify(out));
  const all = Object.values(out);
  console.log(`Fertig: ${n} geprüft. Insgesamt ${all.length} Produkte mit Größentabelle, davon ${all.filter((x) => x.sizes || x.ref).length} mit ausgelesenen Maßen.`);
}

main();
