// Bildersuche: berechnet für jedes Produktbild einen "Fingerabdruck" (MobileCLIP, 512 Zahlen)
// und schreibt docs/data/emb.bin (int8) + docs/data/emb-ids.json. Nur neue Bilder werden gerechnet.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AutoProcessor, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.join(ROOT, 'docs');
const BIN = path.join(DOCS, 'data', 'emb.bin');
const IDS = path.join(DOCS, 'data', 'emb-ids.json');
const DIM = 512;
const MODEL = 'Xenova/mobileclip_s0';
const MAX_MINUTES = +(process.env.EMBED_MINUTES || 150);

const { products } = JSON.parse(await fs.readFile(path.join(DOCS, 'data', 'products.json'), 'utf8'));

// Bisherige Fingerabdrücke laden (Schlüssel = Bilddatei, damit ein neues Bild neu gerechnet wird)
const old = new Map();
try {
  const ids = JSON.parse(await fs.readFile(IDS, 'utf8'));
  const buf = await fs.readFile(BIN);
  ids.keys.forEach((k, i) => old.set(k, buf.subarray(i * DIM, (i + 1) * DIM)));
} catch { /* erster Lauf */ }

const proc = await AutoProcessor.from_pretrained(MODEL);
const model = await CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: 'q8' });   // gleiche Datei wie im Browser

const end = Date.now() + MAX_MINUTES * 60000;
const keys = [], vecs = [];
let fresh = 0, failed = 0;
for (const p of products) {
  if (!p.img) continue;
  const key = p.img;
  let v = old.get(key);
  if (!v && Date.now() < end) {
    try {
      const img = await RawImage.fromBlob(new Blob([await fs.readFile(path.join(DOCS, p.img))]));
      const { image_embeds } = await model(await proc(img));
      const f = image_embeds.normalize(2, -1).data;
      v = Buffer.alloc(DIM);
      for (let i = 0; i < DIM; i++) v.writeInt8(Math.max(-127, Math.min(127, Math.round(f[i] * 300))), i);   // Werte liegen bei ±0,4 → ±120
      fresh++;
      if (fresh % 500 === 0) console.log(`  ${fresh} Bilder gerechnet`);
    } catch (e) { if (failed++ < 3) console.warn('Fehler bei', p.img, e.message); continue; }
  }
  if (!v) continue;
  keys.push(key); vecs.push(v);
}

// products.json kann ein Bild mehrfach enthalten – Fingerabdruck nur einmal speichern
const seen = new Set(); const K = [], V = [];
keys.forEach((k, i) => { if (!seen.has(k)) { seen.add(k); K.push(k); V.push(vecs[i]); } });
await fs.writeFile(BIN, Buffer.concat(V));
await fs.writeFile(IDS, JSON.stringify({ model: MODEL, dim: DIM, scale: 300, keys: K }));
console.log(`Fertig: ${K.length} Bilder in der Bildersuche (${fresh} neu, ${failed} fehlerhaft)`);
