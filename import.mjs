// Finds-Import: liest Yupoo-Alben von Verkäufern, löst Weidian-Links auf,
// liest Google-Sheets, lädt Bilder herunter und schreibt docs/data/products.json.
// Läuft mit Node 18+ ohne Zusatzpakete:  node import.mjs
// Optionen:  --limit=20   (nur die ersten N neuen Alben je Verkäufer, zum Testen)

import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { postprocess } from './postprocess.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(ROOT, 'docs');
const IMG_DIR = path.join(SITE, 'img');
const OUT = path.join(SITE, 'data', 'products.json');
const CACHE = path.join(ROOT, 'cache.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#x3D;/g, '=').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const stripTags = (s) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// ---------- Parser (werden auch in test.mjs geprüft) ----------

export function parseTotalPages(html) {
  const m = html.match(/(?:insgesamt|total|共)\s*(\d+)\s*(?:Seiten|pages|页)/i);
  if (m) return +m[1];
  const nums = [...html.matchAll(/albums\?page(?:=|&#x3D;)(\d+)/g)].map((x) => +x[1]);
  return nums.length ? Math.max(...nums) : 1;
}

export function parseAlbumList(html) {
  const out = [];
  const re = /<a\b[^>]*class="album3?__main"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0].slice(0, m[0].indexOf('>') + 1);
    const href = (tag.match(/href="([^"]+)"/) || [])[1] || '';
    const id = (href.match(/\/albums\/(\d+)/) || [])[1];
    if (!id) continue;
    const title = decode((tag.match(/title="([^"]*)"/) || [])[1] || '').trim();
    const catId = ((tag.match(/data-album-id="(\d+)-/) || [])[1]) || '';
    const cover = (m[1].match(/data-origin-src="(https:\/\/photo\.yupoo\.com\/[^"]+)"/) || [])[1] || '';
    out.push({ id, title, catId, cover: cover.replace(/\/(small|square|thumb)\.(\w+)$/, '/medium.$2') });
  }
  return out;
}

// Alle Fotos eines Yupoo-Albums (ohne Videos), in der Reihenfolge des Albums
export function parseAlbumPhotos(html) {
  const out = [];
  for (const m of html.matchAll(/<img\b[^>]*data-type="photo"[^>]*>/g)) {
    const t = m[0];
    const src = (t.match(/data-src="([^"]+)"/) || t.match(/data-origin-src="([^"]+)"/) || [])[1];
    if (!src || !/photo\.yupoo\.com/.test(src)) continue;
    const w = +((t.match(/data-width="(\d+)"/) || [])[1] || 0), h = +((t.match(/data-height="(\d+)"/) || [])[1] || 0);
    out.push({ url: src.startsWith('//') ? 'https:' + src : src, w, h });
  }
  return out;
}

export function parseCategories(html) {
  const map = {};
  for (const m of html.matchAll(/href="\/categories\/(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
    const name = stripTags(m[2]);
    if (name && !map[m[1]]) map[m[1]] = name;
  }
  return map;
}

export function parseAlbumDescription(html) {
  const m = html.match(/class="showalbumheader__gallerysubtitle[^"]*"[^>]*>([\s\S]*?)<\/div>/);
  if (!m) return { text: '', links: [] };
  const raw = m[1];
  const links = [...raw.matchAll(/https?:\/\/(?:k\.youshop10\.com|weidian\.com|[\w.]*v\.weidian\.com|item\.taobao\.com|[a-z]\.tb\.cn)\/[^\s<"'%]+/g)].map((x) => decode(x[0]));
  return { text: stripTags(raw), links: [...new Set(links)] };
}

export function parsePriceCny(text) {
  const t = (text || '').normalize('NFKC');
  const m = t.match(/price\s*[:：]?\s*[¥￥]?\s*(\d{2,5})/i) || t.match(/(\d{2,5})\s*(?:cny|rmb|元)/i) || t.match(/[¥￥]\s*(\d{2,5})/) ||
    t.match(/\b(\d{2,5})\s*[Y¥]\b/) || t.match(/\b(\d{2,5})[Y¥]/) || t.match(/^[A-Z]\d{2,4}\s*\/\s*(\d{2,5})\s*$/);
  const n = m ? +m[1] : null;
  return n && n >= 15 && n <= 20000 ? n : null;
}

// Räumt Namen auf: Preise, Codes, [✅LEGIT], Trennstriche usw.
export function tidyName(name) {
  return (name || '').normalize('NFKC')
    .replace(/price\s*[:：]?\s*[¥￥]?\s*\d+\s*(cny|rmb|元)?/gi, ' ')
    .replace(/\b\d{2,5}\s*(cny|rmb)\b/gi, ' ')
    .replace(/\[?\s*✅?\s*legit\s*\]?/gi, ' ')
    .replace(/^\s*size\s+/i, '')
    .replace(/\b\d\/V\b/gi, ' ')
    .replace(/\s*\|\s*/g, ' · ')
    .replace(/\(\s*\)+|\(\s*$/g, ' ').replace(/(^|\s)\)+/g, ' ').replace(/[_\s]+$/g, '')
    .replace(/(^|\s)[A-Z]{2,4}\d{1,4}(?=\s|$)/g, ' ')
    .replace(/^[\s·]+|[\s·]+$/g, '')
    .replace(/(\s*·\s*)+/g, ' · ')
    .replace(/\s+/g, ' ').trim();
}

const BRAND_ALIASES = [
  [/dii?or/i, 'Dior'], [/herm/i, 'Hermès'], [/off+.*whit/i, 'Off-White'], [/ami+r+i/i, 'Amiri'],
  [/bott?eg/i, 'Bottega Veneta'], [/asi?c/i, 'Asics'], [/burberr/i, 'Burberry'], [/miu/i, 'Miu Miu'],
  [/loro/i, 'Loro Piana'], [/balenc|^bc\*?$/i, 'Balenciaga'], [/prad/i, 'Prada'], [/gucc/i, 'Gucci'],
  [/zeg/i, 'Zegna'], [/loewe/i, 'Loewe'], [/ri+ck/i, 'Rick Owens'], [/valent/i, 'Valentino'], [/chan/i, 'Chanel']
];

export function brandFrom(catName) {
  const n = (catName || '').normalize('NFKC').replace(/[▶※\-*]/g, ' ').trim();
  for (const [re, b] of BRAND_ALIASES) if (re.test(n)) return b;
  return '';
}

export function cleanName(title, descText, brand) {
  let t = (title || '').normalize('NFKC');
  // Acmeco: Titel sind Codes wie "B145/1250" -> Name aus der Beschreibung
  if (/^[A-Z]\d{2,4}\s*\/\s*\d+$/.test(t.trim()) && descText) {
    t = descText.split(/weidian|⬇|https?:/i)[0];
    t = t.replace(/zzztopxx|acme co\.?|made|&/gi, ' ');
  }
  t = t
    .replace(/¥\s*\d+|\b\d{2,5}\s*[Y¥元]/g, ' ')
    .replace(/[（(]?\b\d{2}(\.5)?\s*-\s*\d{2}(\.5)?[）)]?/g, ' ')
    .replace(/[一-鿿]+/g, ' ')
    .replace(/\bA?J\s?(\d{1,2})\b/gi, 'Air Jordan $1')
    .replace(/Air Jordan Air Jordan/gi, 'Air Jordan')
    .replace(/【\s*([^】]*?)\s*】/g, ' ($1) ')
    .replace(/\s+/g, ' ').replace(/\(\s*\)/g, '').trim();
  t = t.replace(/(^|\s)(H\*|lp|offwhite)(?=\s|$)/gi, ' ').replace(/\(\s*Batch\s*\)/gi, ' ');
  const batches = [...t.matchAll(/\(([^)]*)\)/g)].map((x) => x[1].trim()).filter(Boolean);
  t = t.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (batches.length) t += ' (' + batches.join(', ') + ')';
  if (brand && !t.toLowerCase().includes(brand.toLowerCase().split(' ')[0])) t = brand + ' ' + t;
  return t.replace(/\s+/g, ' ').trim().split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}


export function unwrapGoogle(href) {
  const h = decode(href);
  const m = h.match(/google\.com\/url\?q=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : h;
}

export function productRef(url) {
  let m = url.match(/usfans\.com\/product\/(\d)\/(\d+)/);
  if (m) return { platform: { 1: 'taobao', 2: '1688', 3: 'weidian' }[m[1]] || 'weidian', id: m[2] };
  m = url.match(/shop_type=(\w+)&(?:amp;)?id=(\d+)/);
  if (m) return { platform: m[1] === 'ali_1688' ? '1688' : m[1], id: m[2] };
  m = url.match(/litbuy\.com\/product\/(\w+)\/([\w-]+)/);
  if (m) return { platform: m[1], id: m[2] };
  m = url.match(/weidian\.com\/item\.html\?itemI[Dd]=(\d+)/);
  if (m) return { platform: 'weidian', id: m[1] };
  m = url.match(/item\.taobao\.com\/item\.htm\?.*?id=(\d+)/);
  if (m) return { platform: 'taobao', id: m[1] };
  return null;
}

// Liest eine Google-Sheet-HTML-Ansicht (htmlview/sheet?gid=...).
// Abschnitte werden durch breite Banner-Zeilen (Bild oder kurzer Text) getrennt.
export function parseSheet(html, sectionNames = []) {
  const rows = html.split(/<tr[\s>]/).slice(1);
  const out = [];
  let section = null, imgSections = 0, headerSeen = false;
  for (const row of rows) {
    const cells = [...row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)].map((m) => ({ attrs: m[1], inner: m[2], text: stripTags(m[2]) }));
    if (!cells.length) continue;
    if (!headerSeen) { if (cells.some((c) => /^PRODUCT$/i.test(c.text))) headerSeen = true; continue; }
    const wide = cells.find((c) => +((c.attrs.match(/colspan="(\d+)"/) || [])[1] || 1) >= 5);
    if (wide) {
      if (/<img/.test(wide.inner) && !wide.text) { section = sectionNames[imgSections] || section; imgSections++; }
      else if (wide.text && wide.text.length < 40 && !/sign up|coupon/i.test(wide.text)) section = wide.text.replace(/\s+/g, '').replace(/^alo$/i, 'Alo');
      continue;
    }
    const linkCell = cells.find((c) => /href="[^"]*(usfans|cnfans|litbuy|weidian|taobao)/.test(c.inner));
    if (!linkCell) continue;
    const url = unwrapGoogle(linkCell.inner.match(/href="([^"]+)"/)[1]);
    const ref = productRef(url);
    if (!ref) continue;
    const nameCell = cells.find((c) => c !== linkCell && c.text && !/^link$/i.test(c.text) && !/^[$€]/.test(c.text));
    if (!nameCell) continue;
    const usd = (cells.find((c) => /^\$\s*[\d.]+/.test(c.text)) || {}).text;
    const eur = (cells.find((c) => /^€\s*[\d.,]+/.test(c.text)) || {}).text;
    const img = (cells[0].inner.match(/<img[^>]*src="([^"]+)"/) || [])[1];
    out.push({
      section, name: nameCell.text.replace(/([a-z])([A-Z])/g, '$1 $2'), ...ref,
      usd: usd ? parseFloat(usd.replace(/[$\s]/g, '')) : null,
      eur: eur ? parseFloat(eur.replace(/[€\s]/g, '').replace(',', '.')) : null,
      img: img ? decode(img) : ''
    });
  }
  return out;
}

// ---------- Netzwerk ----------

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

// Löst Shop-Links (Weidian-Kurzlink, Weidian, Taobao) zu {platform, id} auf.
async function resolveRef(link) {
  const known = productRef(link);
  if (known) return known;
  let url = link;
  for (let hop = 0; hop < 6; hop++) {
    const res = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': UA } }).catch(() => null);
    if (!res) return null;
    const loc = res.headers.get('location');
    if (loc) { const r = productRef(new URL(loc, url).href); if (r) return r; url = new URL(loc, url).href; continue; }
    const body = await res.text().catch(() => '');
    const lb = body.match(/litbuy\.com\/product\/\w+\/[\w-]+/);   // Litbuy-Kurzlink mit Weiterleitung per Seite
    if (lb) return productRef(lb[0]);
    const w = body.match(/weidian\.com\/item\.html\?itemI[Dd]=(\d+)/) || body.match(/itemI[Dd]=(\d{8,})/);
    if (w) return { platform: 'weidian', id: w[1] };
    const t = body.match(/item\.taobao\.com\/item\.htm\?[^"']*?id=(\d+)/) || body.match(/[?&]id=(\d{10,})/);
    if (t && /tb\.cn|taobao/.test(url)) return { platform: 'taobao', id: t[1] };
    return null;
  }
  return null;
}

// Fragt Litbuy nach Produktdaten (Hauptbild, Preis in Yuan, Titel). Braucht keine Anmeldung.
async function litbuyInfo(platform, id) {
  const ch = platform === '1688' ? '1688' : platform;
  const txt = await get(`https://gateway.litbuy.com/unified-service/catalog-service/profile?channel=${ch}&refresh=0&spuNo=${id}&activityCode=&linkSearch=false`, { tries: 2 });
  try {
    const j = JSON.parse(txt || '{}'); const r = j.result;
    litbuyInfo.last = r ? 'ok' : (j.message || '');
    if (!r) return null;
    return { img: r.mainImg || (r.imageList || [])[0] || '', cny: r.priceCNY ? Math.round(+r.priceCNY) : null, title: r.subject || '', shop: r.shopName || '', usd: r.priceUSD ? Math.round(+r.priceUSD * 100) / 100 : null };
  } catch { litbuyInfo.last = ''; return null; }
}

// Ersatz, wenn Litbuy blockt: Bild, Name und Preis von GoodsQC (goodsqc.com/product/<plattform>/<id>)
async function goodsqcInfo(platform, id) {
  const html = await get(`https://www.goodsqc.com/product/${platform}/${encodeURIComponent(id)}`, { tries: 2 });
  if (!html) return null;
  const img = decode((html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/) || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/) || [])[1] || '');
  let title = stripTags((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
  if (!title) title = decode((html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/) || [])[1] || '').replace(/\s*QC Photos.*$/i, '').replace(/\s*\|\s*GoodsQC.*$/i, '');
  const body = stripTags(html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' '));
  const pm = body.match(/(\d{1,6}(?:\.\d{1,2})?)\s*¥/) || body.match(/¥\s*(\d{1,6}(?:\.\d{1,2})?)/);
  const cny = pm ? Math.round(+pm[1]) : null;
  if (!title || !img) return null;
  return { img, title, cny, usd: null, shop: '' };
}

async function weidianImage(itemId) {
  const html = await get('https://weidian.com/item.html?itemID=' + itemId);
  if (!html) return null;
  const m = html.match(/https?:\/\/si\.geilicdn\.com\/(?:wdseller|pcitem|open)[^"'\s)]+?\.(?:jpg|jpeg|png|webp)/);
  return m ? m[0] : null;
}


let sharp = null;
try { sharp = (await import('sharp')).default; } catch { /* ohne sharp: Bilder in Originalgröße */ }

async function saveImage(buf, file, size) {
  if (!buf || buf.length < 3000) return '';
  const dest = path.join(IMG_DIR, file);
  if (sharp) {
    try { await sharp(buf).resize(size, size, { fit: 'contain', background: '#ffffff' }).jpeg({ quality: 76 }).toFile(dest); return 'img/' + file; } catch { /* Fallback unten */ }
  }
  await fs.writeFile(dest, buf);
  return 'img/' + file;
}

const links = (cfg, platform, id) => ({
  litbuy: `https://litbuy.com/product/${platform}/${id}?inviteCode=${cfg.codes.litbuyInvite}`,
  usfans: `https://www.usfans.com/product/${{ taobao: 1, '1688': 2, weidian: 3 }[platform] || 3}/${id}?ref=${cfg.codes.usfansRef}`
});

// Erkennt die Produktart aus Titel, Yupoo-Kategorie und Beschreibung (deutsch, englisch, chinesisch).
const CAT_RULES = [
  ['shoes', /\b(sneakers?|shoes?|trainers?|runners?|slides?|loafers?|boots?|clogs?|sandals?|slippers?|flip[- ]?flops?|jordan|aj ?\d|dunk|yeezy|air max|af1|b\d{2}\b|9060|samba|gazelle|speedcat|cloudtilt|cloudmonster)\b|鞋|靴|拖/i],
  ['shorts', /\b(shorts|jorts|swim ?trunks|board ?shorts)\b|短裤|五分裤/i],
  ['jackets', /\b(jackets?|jacke|coats?|parka|puffer|down|vests?|weste|gilet|bomber|windbreaker|shell jacket|maya|softshell|fleece jacket)\b|外套|羽绒|夹克|大衣|马甲|冲锋衣|棉服/i],
  ['hoodies', /\b(hoodies?|sweaters?|sweatshirts?|cardigans?|knit\w*|crewneck|pullover|zip[- ]?up|tracksuit|tech fleece)\b|卫衣|毛衣|针织|开衫/i],
  ['pants', /\b(pants|jeans|joggers?|trousers|shorts|sweatpants|cargo)\b|裤/i],
  ['tees', /\b(t-?shirts?|tees?|shirts?|polos?|long ?sleeves?|tank)\b|短袖|长袖|衬衫|T恤|polo/i],
  ['acc', /\b(caps?|hats?|beanies?|belts?|bags?|wallets?|scarf|scarves|glasses|sunglasses|socks|underwear|boxers?|backpack|cardholder|necklace|bracelet|ring)\b|帽|包|眼镜|袜|内裤|皮带|围巾/i]
];

export function guessCategory(text, fallback) {
  for (const [cat, re] of CAT_RULES) if (re.test(text || '')) return cat;
  return fallback;
}

// Unterkategorie im Women-Bereich (gleiche Namen wie im Women-Sheet)
function womenSub(name, cat) {
  const t = (name || '').normalize('NFKC');
  if (/\b(bags?|handbag|tote|purse|wallet|clutch)\b|包/i.test(t)) return 'Taschen';
  if (/\b(dress|skirt)\b|裙/i.test(t)) return 'Kleider & Röcke';
  if (/\b(perfume|parfum|fragrance)\b|香水/i.test(t)) return 'Parfum';
  if (/\b(airpods|earbuds|headphones?|phone ?case|iphone)\b|耳机|手机壳/i.test(t)) return 'Elektronik';
  if (/\b(sweater|knit|cardigan|pullover)\b|毛衣|针织/i.test(t)) return 'Sweater';
  if (/\b(tank|cami|crop|bra|bodysuit|top)\b|背心|吊带/i.test(t)) return 'Tops';
  return { shoes: 'Schuhe', jackets: 'Jacken', hoodies: 'Hoodies', tees: 'T-Shirts', pants: 'Hosen', shorts: 'Shorts', acc: 'Accessoires' }[cat] || 'Sonstiges';
}

const SUB_LABEL = { shoes: 'Schuhe', jackets: 'Jacken', hoodies: 'Hoodies & Strick', tees: 'T-Shirts & Shirts', pants: 'Hosen', shorts: 'Shorts', acc: 'Accessoires', other: 'Sonstiges' };
const archiveSub = (name) => SUB_LABEL[guessCategory(name, 'other')];

function niceName(c, s) {
  const t = tidyName(c.name);
  if (/[a-zäöü]{3,}/i.test(t.replace(/\b(batch|size)\b/gi, ''))) return t;
  return [c.brand || s.name, t].filter(Boolean).join(' ');
}

function toProduct(cfg, s, key, c) {
  const ref = c.ref || { platform: 'weidian', id: c.weidianId };
  return {
    id: key, seller: s.name, category: c.cat || (s.category === 'auto' ? 'other' : guessCategory(c.name, s.category)),
    brand: c.brand, name: niceName(c, s),
    priceCny: c.cny || parsePriceCny(c.name), priceEur: (c.cny || parsePriceCny(c.name)) ? Math.round((c.cny || parsePriceCny(c.name)) * cfg.cnyToEur) : null,
    img: c.img, album: c.album, firstSeen: c.firstSeen || '', ...links(cfg, ref.platform, ref.id),
    ...(s.category === 'archive' ? { sub: archiveSub(c.name) } : {})
  };
}

// ---------- Ablauf ----------

async function main() {
  const cfg = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? +limitArg.split('=')[1] : Infinity;
  await fs.mkdir(IMG_DIR, { recursive: true });
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  const cache = JSON.parse(await fs.readFile(CACHE, 'utf8').catch(() => '{}'));
  const products = [];
  // Zeitlimit: danach keine neuen Alben mehr holen, sondern sauber speichern (GitHub bricht nach 6 h ab)
  const deadline = Date.now() + (cfg.maxRunMinutes || 150) * 60000;
  const timeUp = () => Date.now() > deadline;

  // ---- Gleiche Titelbilder: Wenn mehrere verschiedene Produkte dasselbe Bild haben (Banner, Platzhalter,
  //      ein Bild für alle Colorways), wird aus dem jeweiligen Yupoo-Album ein eigenes Foto genommen ----
  {
    const fixEnd = Date.now() + (cfg.coverFixMinutes || 45) * 60000;
    const sha = (buf) => crypto.createHash('sha1').update(buf).digest('hex');
    const groups = new Map(), used = new Set();
    // Verkäufer mit "yupooImages" bekommen ihre Bilder von yupoo-images.mjs (mit Bilderkennung)
    const ownPass = new Set(cfg.sellers.filter((s) => s.yupooImages).map((s) => s.name + ':'));
    const handledElsewhere = (k) => ownPass.has(k.slice(0, k.indexOf(':') + 1));
    for (const [key, c] of Object.entries(cache)) {
      if (!c || c.skip || !c.img) continue;
      const buf = await fs.readFile(path.join(SITE, c.img)).catch(() => null);
      if (!buf) continue;
      const h = sha(buf); used.add(h);
      if (!groups.has(h)) groups.set(h, []);
      groups.get(h).push(key);
    }
    const todo = [];
    for (const keys of groups.values()) {
      const refs = new Set(keys.map((k) => { const r = cache[k].ref || {}; return r.platform + ':' + (r.id || cache[k].weidianId); }));
      if (keys.length < 2 || refs.size < 2) continue;   // gleiches Produkt doppelt -> regelt die Seite selbst
      for (const k of keys) if (cache[k].album && !cache[k].coverFixed && !handledElsewhere(k)) todo.push(k);
    }
    // Produkte ganz ohne Bild: auch aus dem Album holen
    for (const [k, c] of Object.entries(cache)) if (c && !c.skip && !c.img && c.album && !c.coverFixed && !handledElsewhere(k)) todo.unshift(k);
    console.log(`\n== Gleiche Titelbilder: ${todo.length} Produkte bekommen ein eigenes Foto ==`);
    let fixed = 0;
    for (const k of todo) {
      if (Date.now() > fixEnd || timeUp()) break;
      const c = cache[k];
      const base = new URL(c.album).origin + '/';
      await sleep(cfg.pauseMs);
      const html = await get(c.album, { referer: base });
      c.coverFixed = 'none';
      if (!html) continue;
      const photos = parseAlbumPhotos(html).filter((p) => !(p.w && p.h && p.w / p.h > 1.5));   // breite Banner überspringen
      for (const ph of photos.slice(0, 6)) {
        const buf = await get(ph.url, { referer: base, binary: true });
        if (!buf || buf.length < 5000) continue;
        const file = k.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-b.jpg';
        const saved = await saveImage(buf, file, cfg.imageSize);
        if (!saved) continue;
        const h = sha(await fs.readFile(path.join(SITE, saved)));   // Vergleich nach dem Verkleinern, wie bei den anderen Bildern
        if (used.has(h)) { await fs.unlink(path.join(SITE, saved)).catch(() => {}); continue; }
        used.add(h); c.img = saved; c.coverFixed = true; fixed++;
        break;
      }
      if (fixed && fixed % 50 === 0) { console.log(`  ${fixed} neue Fotos`); await fs.writeFile(CACHE, JSON.stringify(cache, null, 1)); }
    }
    console.log(`${fixed} Produkte haben jetzt ein eigenes Foto`);
  }

  // ---- Eigene Litbuy-Bestellungen (orders.txt: eine Zeile pro Produkt, w=weidian, t=taobao, a=1688) ----
  const orderLines = (await fs.readFile(path.join(ROOT, 'orders.txt'), 'utf8').catch(() => '')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (orderLines.length) {
    console.log(`\n== Meine Orders: ${orderLines.length} ==`);
    const P = { w: 'weidian', t: 'taobao', a: '1688' };
    let n = 0;
    for (const line of orderLines) {
      const platform = P[line[0]]; const id = line.slice(1);
      if (!platform || !id) continue;
      const key = `orders:${platform}:${id}`;
      let c = cache[key];
      if (!c) {
        if (timeUp()) continue;
        const info = await litbuyInfo(platform, id);
        await sleep(400);
        if (!info || !info.title) { cache[key] = { skip: true, reason: 'nicht bei Litbuy gefunden' }; continue; }
        const file = `orders-${platform}-${id.replace(/[^\w-]/g, '').slice(-40)}.jpg`;
        const img = info.img ? await saveImage(await get(info.img, { binary: true }), file, cfg.imageSize) : '';
        const name = tidyName(info.title).slice(0, 120);
        c = cache[key] = { name, cny: info.cny, ref: { platform, id }, cat: guessCategory(name, 'other'), img, shop: info.shop, firstSeen: new Date().toISOString().slice(0, 10) };
        console.log(`  + [${c.cat}] ${name}`);
        if (++n % 25 === 0) await fs.writeFile(CACHE, JSON.stringify(cache, null, 1));
      }
      if (c.skip) continue;
      products.push({
        id: key, seller: c.shop || 'Damons Orders', category: c.cat, brand: '', name: c.name, mine: true,
        priceCny: c.cny, priceEur: c.cny ? Math.round(c.cny * cfg.cnyToEur) : null,
        img: c.img, firstSeen: c.firstSeen, ...links(cfg, platform, id)
      });
    }
  }


  // ---- Creator-Finds (creator-finds/<slug>.txt: ein Litbuy-Link pro Zeile, auch Kurzlinks litbuy.shop/lit/...) ----
  //      Kommen als erstes auf die Creator-Seite (vor die Zufallsauswahl) und bei Creatorinnen als erstes in Women.
  {
    const dir = path.join(ROOT, 'creator-finds');
    const files = (await fs.readdir(dir).catch(() => [])).filter((f) => f.endsWith('.txt'));
    const creators = JSON.parse(await fs.readFile(path.join(SITE, 'data', 'creators.json'), 'utf8').catch(() => '[]'));
    for (const f of files) {
      const slug = f.slice(0, -4).toLowerCase();
      const cr = creators.find((x) => x.slug === slug) || {};
      const women = cr.g === 'w';
      const links_ = (await fs.readFile(path.join(dir, f), 'utf8')).split(/\r?\n/).map((l) => l.trim()).filter((l) => /^https?:\/\//.test(l));
      console.log(`\n== Finds von ${cr.name || slug}: ${links_.length} Links ==`);
      const seen = new Set(); let n = 0;
      for (const link of links_) {
        const lk = 'link:' + link.replace(/^https?:\/\//, '').replace(/[?#].*$/, '');
        let ref = cache[lk] && cache[lk].ref;
        if (!ref) {
          ref = await resolveRef(link);
          await sleep(400);
          if (!ref) { console.warn('  Link nicht aufgelöst:', link); continue; }
          cache[lk] = { ref };
        }
        const key = `${slug}:${ref.platform}:${ref.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let c = cache[key];
        if (!c || (c.skip && (!c.gq || c.retry !== new Date().toISOString().slice(0, 10)))) {
          let info = await litbuyInfo(ref.platform, ref.id);
          await sleep(400);
          if (!info || !info.title) { info = await goodsqcInfo(ref.platform, ref.id); if (info) console.log('  (von GoodsQC)'); await sleep(400); }
          if (!info || !info.title) { cache[key] = { skip: true, gq: true, retry: new Date().toISOString().slice(0, 10), reason: 'weder bei Litbuy noch bei GoodsQC gefunden' }; console.warn('  nicht gefunden:', key); continue; }
          const file = `${slug}-${ref.platform}-${String(ref.id).replace(/[^\w-]/g, '').slice(-40)}.jpg`;
          const img = info.img ? await saveImage(await get(info.img, { binary: true }), file, cfg.imageSize) : '';
          const name = tidyName(info.title).slice(0, 120);
          const cat = guessCategory(name, 'other');
          c = cache[key] = { name, cny: info.cny, usd: info.usd, ref, cat, sub: women ? womenSub(name, cat) : '', img, shop: info.shop, firstSeen: new Date().toISOString().slice(0, 10) };
          console.log(`  + [${c.sub || c.cat}] ${name}`);
          if (++n % 25 === 0) await fs.writeFile(CACHE, JSON.stringify(cache, null, 1));
        }
        if (c.skip) continue;
        products.push({
          id: key, seller: (cr.name || slug) + 's Finds', category: women ? 'women' : c.cat, sub: c.sub || '', brand: '', name: c.name, by: slug,
          priceCny: c.cny, priceEur: c.cny ? Math.round(c.cny * cfg.cnyToEur) : null,
          img: c.img, firstSeen: c.firstSeen, ...links(cfg, ref.platform, ref.id)
        });
      }
    }
  }

  // ---- StylesFinder-Finds (stylesfinder.txt: "# Abschnitt", darunter "w<ID>|Name") ----
  //      Name kommt aus der Liste, Bild + Preis von GoodsQC (Litbuy blockt automatische Abfragen), Kategorie nach Produktart.
  {
    const lines = (await fs.readFile(path.join(ROOT, 'stylesfinder.txt'), 'utf8').catch(() => '')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const P = { w: 'weidian', t: 'taobao', a: '1688' };
    let shop = 'StylesFinder', n = 0;
    if (lines.length) console.log(`\n== StylesFinder: ${lines.filter((l) => !l.startsWith('#')).length} ==`);
    for (const line of lines) {
      if (line.startsWith('#')) { const h = line.slice(1).trim(); if (h && !/^StylesFinder-Finds/i.test(h)) shop = h + ' Finds'; continue; }
      const [ref, given] = line.split('|');
      const platform = P[ref[0]]; const id = ref.slice(1);
      if (!platform || !id) continue;
      const key = `sf:${platform}:${id}`;
      let c = cache[key];
      // Nicht gefundene Produkte höchstens einmal pro Tag neu versuchen
      if (!c || (c.skip && c.retry !== new Date().toISOString().slice(0, 10))) {
        if (timeUp()) continue;
        const info = await goodsqcInfo(platform, id);
        await sleep(800);
        if (!info || !info.img) { cache[key] = { skip: true, retry: new Date().toISOString().slice(0, 10), reason: 'nicht bei GoodsQC gefunden' }; console.warn('  nicht gefunden:', key); continue; }
        const file = `sf-${platform}-${id.replace(/[^\w-]/g, '').slice(-40)}.jpg`;
        const img = await saveImage(await get(info.img, { binary: true }), file, cfg.imageSize);
        const name = (given || tidyName(info.title)).trim().slice(0, 120);
        c = cache[key] = { name, cny: info.cny, ref: { platform, id }, cat: guessCategory(name, /\b(watch(es)?|aquanauts?|gmt|whoop|cardholders?|key holder|clutch|briefcases?|duffle ?bags?|dufflebag|suitcases?|umbrella|gloves?|keys)\b/i.test(name) ? 'acc' : 'other'), img, firstSeen: new Date().toISOString().slice(0, 10) };
        console.log(`  + [${c.cat}] ${name}`);
        if (++n % 25 === 0) await fs.writeFile(CACHE, JSON.stringify(cache, null, 1));
      }
      if (c.skip) continue;
      products.push({
        id: key, seller: shop, category: 'oldmoney', sub: ({ shoes: 'Schuhe', jackets: 'Jacken', hoodies: 'Hoodies & Strick', tees: 'T-Shirts & Hemden', pants: 'Hosen', shorts: 'Shorts', acc: 'Accessoires, Taschen & Uhren', other: 'Lifestyle & Deko' })[c.cat] || 'Sonstiges', brand: '', name: c.name,
        priceCny: c.cny, priceEur: c.cny ? Math.round(c.cny * cfg.cnyToEur) : null,
        img: c.img, firstSeen: c.firstSeen, ...links(cfg, platform, id)
      });
    }
  }

  // ---- Archive-Finds (archive.txt: "# Verkäufer" als Überschrift, darunter eine Zeile pro Produkt, w=weidian, t=taobao, a=1688) ----
  {
    const lines = (await fs.readFile(path.join(ROOT, 'archive.txt'), 'utf8').catch(() => '')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const P = { w: 'weidian', t: 'taobao', a: '1688' };
    let shop = 'Archive', n = 0;
    if (lines.length) console.log(`\n== Archive: ${lines.filter((l) => !l.startsWith('#')).length} ==`);
    for (const line of lines) {
      if (line.startsWith('#')) { shop = line.slice(1).trim() || 'Archive'; continue; }
      const platform = P[line[0]]; const id = line.slice(1);
      if (!platform || !id) continue;
      const key = `archive:${platform}:${id}`;
      let c = cache[key];
      if (!c) {
        if (timeUp()) continue;
        const info = await litbuyInfo(platform, id);
        await sleep(400);
        if (!info || !info.title) { cache[key] = { skip: true, reason: 'nicht bei Litbuy gefunden' }; continue; }
        const file = `archive-${platform}-${id.replace(/[^\w-]/g, '').slice(-40)}.jpg`;
        const img = info.img ? await saveImage(await get(info.img, { binary: true }), file, cfg.imageSize) : '';
        const name = tidyName(info.title).slice(0, 120);
        c = cache[key] = { name, cny: info.cny, usd: info.usd, ref: { platform, id }, img, firstSeen: new Date().toISOString().slice(0, 10) };
        console.log(`  + [archive] ${name}`);
        if (++n % 25 === 0) await fs.writeFile(CACHE, JSON.stringify(cache, null, 1));
      }
      if (c.skip) continue;
      products.push({
        id: key, seller: shop, category: 'archive', sub: archiveSub(c.name), brand: '', name: c.name,
        priceCny: c.cny, priceEur: c.cny ? Math.round(c.cny * cfg.cnyToEur) : null,
        img: c.img, firstSeen: c.firstSeen, ...links(cfg, platform, id)
      });
    }
  }

  for (const s of cfg.sellers) {
    console.log(`\n== ${s.name} ==`);
    const exclude = s.exclude ? new RegExp(s.exclude, 'i') : null;
    const first = await get(s.yupoo + '/albums?page=1');
    if (!first) {
      console.warn('Katalog nicht erreichbar – nehme die bekannten Produkte aus dem Speicher');
      for (const [key, c] of Object.entries(cache)) if (key.startsWith(s.name + ':') && !c.skip) products.push(toProduct(cfg, s, key, c));
      continue;
    }
    const cats = parseCategories(first);
    const pages = parseTotalPages(first);
    let albums = parseAlbumList(first);
    for (let p = 2; p <= Math.min(pages, Math.ceil((s.maxAlbums || cfg.maxAlbums || 1e9) / 50) + 1); p++) {
      await sleep(cfg.pauseMs);
      const h = await get(s.yupoo + '/albums?page=' + p);
      if (h) albums.push(...parseAlbumList(h));
    }
    albums = albums.filter((a, i, arr) => arr.findIndex((b) => b.id === a.id) === i).slice(0, s.maxAlbums || cfg.maxAlbums || Infinity);
    console.log(`${albums.length} Alben auf ${pages} Seiten`);

    let fresh = 0, backfill = 0, litbuyFixes = 0;
    for (const a of albums) {
      const key = s.name + ':' + a.id;
      const catName = cats[a.catId] || '';
      if (exclude && exclude.test((a.title + ' ' + catName).normalize('NFKC'))) continue;
      let c = cache[key];
      if (!c) {
        if (timeUp() || fresh >= Math.min(limit, s.maxNewPerRun || cfg.maxNewPerRun || Infinity)) continue;
        fresh++;
        await sleep(cfg.pauseMs);
        const albumUrl = `${s.yupoo}/albums/${a.id}?uid=1`;
        const html = await get(albumUrl, { referer: s.yupoo + '/' });
        const desc = html ? parseAlbumDescription(html) : { text: '', links: [] };
        if (exclude && exclude.test(desc.text)) { cache[key] = { skip: true }; continue; }
        let ref = null;
        for (const l of desc.links) { ref = await resolveRef(l); if (ref) break; }
        if (!ref) { cache[key] = { skip: true, reason: 'kein Shop-Link' }; continue; }
        const brand = brandFrom(catName);
        const name = cleanName(a.title, desc.text, brand) || catName.normalize('NFKC');
        const cny = parsePriceCny(a.title) || parsePriceCny(desc.text);
        // Kategorie: bei festen Schuh-Verkäufern Schuhe, ausser es ist eindeutig Kleidung; sonst automatisch
        const raw = `${a.title} ${catName.normalize('NFKC')} ${desc.text}`;
        const cat = s.category === 'auto' ? guessCategory(raw, s.defaultCategory || 'other') : guessCategory(/cloth/i.test(catName.normalize('NFKC')) ? raw : '', s.category);
        if ((s.skipCategories || []).includes(cat)) { cache[key] = { skip: true, reason: 'Kategorie ' + cat }; continue; }
        // Bild: erst Yupoo-Cover (mit Referer), sonst erstes Bild der Weidian-Seite
        const file = `${s.name.toLowerCase()}-${a.id}.jpg`;
        let img = a.cover ? await get(a.cover, { referer: s.yupoo + '/', binary: true }) : null;
        // yupooImages: keine Weidian-/Litbuy-Bilder (dort zensiert) – yupoo-images.mjs sucht danach ein Albumfoto aus
        if ((!img || img.length < 5000) && ref.platform === 'weidian' && !s.yupooImages) {
          const w = await weidianImage(ref.id);
          if (w) img = await get(w + '?w=800&h=800', { binary: true });
        }
        let saved = await saveImage(img, file, cfg.imageSize);
        let cnyFinal = cny;
        if (!saved || !cnyFinal) {
          const info = await litbuyInfo(ref.platform, ref.id);
          if (info && !saved && info.img && !s.yupooImages) saved = await saveImage(await get(info.img, { binary: true }), file, cfg.imageSize);
          if (info && !cnyFinal) cnyFinal = info.cny;
        }
        c = cache[key] = { name, cny: cnyFinal, ref, cat, img: saved, album: albumUrl, brand, firstSeen: new Date().toISOString().slice(0, 10) };
        console.log(`  + [${cat}] ${name}  (¥${cnyFinal ?? '?'}, ${ref.platform} ${ref.id})`);
        if (fresh % 20 === 0) await fs.writeFile(CACHE, JSON.stringify(cache, null, 1));
      }
      if (!c.skip && !c.cny && !c.priceChecked && !timeUp() && backfill < 300) {
        backfill++;
        await sleep(cfg.pauseMs);
        const h = await get(c.album || `${s.yupoo}/albums/${a.id}?uid=1`, { referer: s.yupoo + '/' });
        if (h) { c.cny = parsePriceCny(a.title) || parsePriceCny(parseAlbumDescription(h).text); c.priceChecked = true; }
      }
      if (!c.skip && (!c.img || !c.cny) && !c.litbuyTried && !timeUp() && litbuyFixes < 400) {
        litbuyFixes++;
        const ref = c.ref || { platform: 'weidian', id: c.weidianId };
        const info = await litbuyInfo(ref.platform, ref.id);
        c.litbuyTried = true;
        if (info) {
          if (!c.cny && info.cny) c.cny = info.cny;
          if (!c.img && info.img && !s.yupooImages) c.img = await saveImage(await get(info.img, { binary: true }), `${s.name.toLowerCase()}-${a.id}.jpg`, cfg.imageSize);
        }
        await sleep(300);
      }
      if (c.skip) continue;
      if (exclude && exclude.test((c.name || '').normalize('NFKC'))) continue;   // z. B. Jordan 1, auch wenn erst der aufgeräumte Name es verrät
      products.push(toProduct(cfg, s, key, c));
    }
  }

  // ---- Google-Sheets (z. B. Women) ----
  for (const sh of cfg.sheets || []) {
    console.log(`\n== Sheet: ${sh.name} ==`);
    const html = await get(sh.url);
    const rows = html ? parseSheet(html, sh.sections) : [];
    console.log(`${rows.length} Produkte im Sheet`);
    let n = 0, sheetFixes = 0;
    for (const r of rows) {
      const key = `${sh.name}:${r.platform}:${r.id}`;
      let c = cache[key];
      if (c && !c.img && !c.litbuyTried && !timeUp() && sheetFixes < 400) {
        sheetFixes++;
        const info = await litbuyInfo(r.platform, r.id);
        c.litbuyTried = true;
        if (info && info.img) c.img = await saveImage(await get(info.img, { binary: true }), `${sh.name.toLowerCase()}-${r.platform}-${r.id}.jpg`, cfg.imageSize);
        await sleep(300);
      }
      if (!c || (!c.img && r.img && !c.imgTried && !timeUp())) {
        if (timeUp() && !c) { products.push({ id: key, seller: sh.name, category: sh.category, sub: r.section || '', brand: '', name: r.name, priceEur: r.eur || (r.usd ? Math.round(r.usd * cfg.usdToEur) : null), img: '', firstSeen: new Date().toISOString().slice(0, 10), ...links(cfg, r.platform, r.id) }); continue; }
        const file = `${sh.name.toLowerCase()}-${r.platform}-${r.id}.jpg`;
        let saved = '';
        if (r.img) { await sleep(150); saved = await saveImage(await get(r.img, { binary: true }), file, cfg.imageSize); }
        if (!saved) {
          const info = await litbuyInfo(r.platform, r.id);
          if (info && info.img) saved = await saveImage(await get(info.img, { binary: true }), file, cfg.imageSize);
        }
        c = cache[key] = { firstSeen: (c && c.firstSeen) || new Date().toISOString().slice(0, 10), img: saved, imgTried: true, litbuyTried: true };
        if (++n % 50 === 0) { console.log(`  ${n} Bilder geladen`); await fs.writeFile(CACHE, JSON.stringify(cache, null, 1)); }
      }
      const eur = r.eur || (r.usd ? Math.round(r.usd * cfg.usdToEur) : null);
      products.push({
        id: key, seller: sh.name, category: sh.category, sub: r.section || '', brand: '', name: r.name,
        priceEur: eur, img: c.img, firstSeen: c.firstSeen, ...links(cfg, r.platform, r.id)
      });
    }
  }

  // ---- Preise in Dollar direkt von Litbuy (so wie Litbuy sie anzeigt) ----
  const priceEnd = deadline + (cfg.priceMinutes || 25) * 60000;   // passt noch ins GitHub-Zeitlimit
  const maxAge = (cfg.priceMaxAgeDays || 14) * 864e5;
  const todo = products.filter((p) => !p.by && !p.id.startsWith('sf:') && cache[p.id] && (!cache[p.id].lb || !cache[p.id].usdDate || Date.now() - Date.parse(cache[p.id].usdDate) > maxAge))
    .sort((a, b) => (cache[a.id].usdDate || '').localeCompare(cache[b.id].usdDate || ''));
  console.log(`\n== Litbuy-Preise: ${todo.length} offen ==`);
  let priced = 0;
  for (const p of todo) {
    if (Date.now() > priceEnd || priced >= (cfg.maxPriceLookups || 9000)) break;
    const m = /\/product\/(\w+)\/([^?]+)/.exec(p.litbuy || '');
    if (!m) continue;
    const info = await litbuyInfo(m[1], decodeURIComponent(m[2]));
    const c = cache[p.id];
    const st = litbuyInfo.last || '';
    if (info) c.lb = 'ok';
    else if (/下架|未找到/.test(st)) c.lb = 'weg';            // beim Verkäufer gelöscht
    else if (st && !/JSON|spider|503|html/i.test(st)) c.lb = 'gesperrt';   // Litbuy sperrt das Markenwort
    else { await sleep(1000); continue; }                   // Litbuy hakt gerade – beim nächsten Mal nochmal
    c.usdDate = new Date().toISOString().slice(0, 10);
    if (info && info.usd) c.usd = info.usd;
    if (info && info.cny && !c.cny) c.cny = info.cny;
    if (++priced % 200 === 0) { console.log(`  ${priced} Preise geholt`); await fs.writeFile(CACHE, JSON.stringify(cache, null, 1)); }
    await sleep(250);
  }
  const rate = cfg.cnyToUsd || 0.177;
  for (const p of products) {
    const c = cache[p.id] || {};
    const cny = p.priceCny || c.cny;
    if (c.lb && c.lb !== 'ok') p.lb = c.lb;
    p.priceUsd = c.usd || (cny ? Math.round(cny * rate * 100) / 100 : (p.priceEur ? Math.round(p.priceEur / cfg.usdToEur) : null));
  }
  console.log(`${priced} Preise von Litbuy geholt, ${products.filter((p) => p.priceUsd).length} Produkte mit Preis`);

  // ---- Produkte ohne Preis: einmal direkt bei Litbuy nachsehen. Gibt es dort keinen Preis
  //      (oder das Produkt nicht mehr), wird es ausgeblendet. ----
  let nachgeprueft = 0, gerettet = 0;
  for (const p of products) {
    if (p.priceUsd || Date.now() > priceEnd + 15 * 60000 || nachgeprueft >= 600) continue;
    const c = cache[p.id];
    if (!c || c.noPriceCheck === new Date().toISOString().slice(0, 10)) continue;
    const m = /\/product\/(\w+)\/([^?]+)/.exec(p.litbuy || '');
    if (!m) continue;
    nachgeprueft++;
    const info = await litbuyInfo(m[1], decodeURIComponent(m[2]));
    const st = litbuyInfo.last || '';
    if (!info && (!st || /JSON|spider|503|html/i.test(st))) { await sleep(1000); continue; }   // Litbuy hakt: nächstes Mal
    c.noPriceCheck = new Date().toISOString().slice(0, 10);
    const cny = info && info.cny, usd = info && info.usd;
    if (cny || usd) { c.cny = c.cny || cny; c.usd = usd || c.usd; p.priceUsd = c.usd || Math.round(cny * rate * 100) / 100; gerettet++; }
    await sleep(300);
  }
  console.log(`Ohne Preis nachgeprüft: ${nachgeprueft}, davon ${gerettet} mit Preis gefunden`);

  await postprocess(products);

  await fs.writeFile(CACHE, JSON.stringify(cache, null, 1));
  await fs.writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), products }, null, 1));
  console.log(`\nFertig: ${products.length} Produkte in docs/data/products.json`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
