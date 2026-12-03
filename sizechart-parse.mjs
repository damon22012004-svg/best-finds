// Liest eine Größentabelle aus OCR-Text (tesseract) und gibt die wichtigsten Maße pro Größe zurück.
// Ergebnis: { sizes: ['S','M',...], chest: [cm Umfang], waist: [cm Umfang], length: [cm], shoulder: [cm] } – fehlende Maße = null

const SEQ = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL'];
const normLabel = (t) => {
  let s = t.toUpperCase().replace(/\$/g, 'S').replace(/[^A-Z0-9]/g, '');
  if (s === '5') s = 'S';
  s = s.replace(/^2XL$/, 'XXL').replace(/^XXXL$/, '3XL').replace(/^XXXXL$/, '4XL').replace(/^XXXXXL$/, '5XL');
  return SEQ.includes(s) ? s : null;
};
// OCR verwechselt in Zahlen gern Buchstaben
const fixNum = (t) => t.replace(/[$Ss]/g, '5').replace(/[Oo]/g, '0').replace(/[lI|]/g, '1').replace(/[Bb]/g, '8').replace(/,/g, '.');
const isNum = (t) => /^\d{1,3}(\.\d)?$/.test(t);

const KEYS = [
  ['chest', /chest|bust|胸/i],
  ['waist', /waist|腰/i],
  ['hip', /hip|臀/i],
  ['length', /length|衣长|裤长|长度|^长/i],
  ['shoulder', /shoulder|肩/i],
  ['sleeve', /sleeve|袖/i],
  ['thigh', /thigh|腿/i],
  ['hem', /hem|cuff|脚口|下摆/i],
  ['weight', /weight|体重|kg|斤/i],
  ['height', /height|身高/i]
];

export function parseSizeChart(text) {
  const lines = text.split(/\n/).map((l) => l.replace(/[（）]/g, (c) => (c === '（' ? '(' : ')')).replace(/\s+/g, ' ').trim()).filter(Boolean);
  // Datenzeilen: Größen-Label (oder unlesbares kurzes Wort) + mindestens 2 Zahlen
  const rows = [];
  lines.forEach((l, i) => {
    const tok = l.split(' ');
    let label = normLabel(tok[0]);
    let rest = tok.slice(1);
    if (!label && isNum(fixNum(tok[0])) && tok.length > 2) { label = null; rest = tok; }   // Zeile ohne Label
    const nums = rest.map(fixNum).filter(isNum).map(Number);
    if (nums.length >= 2 && (label || tok[0].length <= 3)) rows.push({ i, label, raw: tok[0], nums });
  });
  if (rows.length < 2) return null;
  // längster Block aufeinanderfolgender Zeilen mit gleich vielen Zahlen
  const count = mode(rows.map((r) => r.nums.length));
  let block = [], cur = [];
  for (const r of rows) {
    if (r.nums.length === count && (!cur.length || r.i - cur[cur.length - 1].i <= 2)) cur.push(r);
    else { if (cur.length > block.length) block = cur; cur = r.nums.length === count ? [r] : []; }
  }
  if (cur.length > block.length) block = cur;
  if (block.length < 2) return null;

  // Labels: unlesbare aus der Reihenfolge ergänzen (S, M, L, XL …)
  const known = block.findIndex((r) => r.label);
  let sizes;
  if (known >= 0) {
    const start = SEQ.indexOf(block[known].label) - known;
    sizes = block.map((r, k) => SEQ[start + k] || r.label || null);
    if (start < 0 || sizes.some((s) => !s)) sizes = block.map((r) => r.label);
    if (sizes.some((s) => !s)) return null;
  } else {
    // Zahlen-Größen (z. B. 28 29 30 oder 46 48 50): erste Spalte ist die Größe
    const first = block.map((r) => r.nums[0]);
    const steps = first.slice(1).map((v, k) => v - first[k]);
    if (!steps.every((s) => s >= 1 && s <= 2) || count < 3) return null;
    sizes = first.map(String);
    block.forEach((r) => r.nums.shift());
  }

  // Spalten zuordnen: Kopfzeilen über der Tabelle nach Stichwörtern durchsuchen (Reihenfolge = Spaltenreihenfolge)
  const ncol = block[0].nums.length;
  const head = lines.slice(Math.max(0, block[0].i - 3), block[0].i).join(' ');
  const found = [];
  for (const [k, re] of KEYS) {
    const g = new RegExp(re.source, 'gi');
    let m; while ((m = g.exec(head))) found.push({ k, at: m.index });
  }
  found.sort((a, b) => a.at - b.at);
  const order = []; for (const f of found) if (!order.includes(f.k)) order.push(f.k);
  const halfHint = /½|1\/2|半/.test(head);
  const col = (k) => {
    const j = order.indexOf(k);
    return j >= 0 && order.length === ncol ? block.map((r) => r.nums[j]) : null;
  };
  const columns = Array.from({ length: ncol }, (_, j) => block.map((r) => r.nums[j]));
  const rising = (v, lo, hi, smin, smax) => v.every((x) => x >= lo && x <= hi) && v.slice(1).every((x, k) => x - v[k] >= smin && x - v[k] <= smax);
  const pick = (cands) => cands.sort((a, b) => (b[b.length - 1] - b[0]) - (a[a.length - 1] - a[0]))[0] || null;

  let chest = col('chest'), waist = col('waist');
  if (!chest && !waist && order.length !== ncol) {
    // ohne lesbare Kopfzeile: nach typischen Wertebereichen raten
    chest = pick(columns.filter((v) => rising(v, 44, 82, 1.5, 6) || rising(v, 86, 170, 3, 12)).map((v) => [...v]));
  }
  const fullCirc = (v, lim) => (v ? v.map((x) => (x < lim || halfHint ? Math.round(x * 2) : x)) : null);
  const res = {
    sizes,
    chest: fullCirc(chest, 85),
    waist: fullCirc(waist, 56),
    length: col('length'),
    shoulder: col('shoulder')
  };
  for (const k of ['chest', 'waist']) if (res[k] && !res[k].every((x, i) => i === 0 || x >= res[k][i - 1])) res[k] = null;
  if (!res.chest && !res.waist && !res.length) return null;
  return res;
}

function mode(a) {
  const c = new Map(); let best = a[0], n = 0;
  for (const x of a) { c.set(x, (c.get(x) || 0) + 1); if (c.get(x) > n) { n = c.get(x); best = x; } }
  return best;
}
