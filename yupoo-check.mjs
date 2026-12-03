// Prüft, welche Yupoo-Subdomains existieren (Name, Albenanzahl, Passwort, Shop-Links).
// Aufruf: node yupoo-check.mjs  (Kandidaten in yupoo-candidates.json: { "Seller": ["sub1","sub2"] })
import fs from 'node:fs/promises';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const cand = JSON.parse(await fs.readFile('yupoo-candidates.json', 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, referer) {
  try {
    const r = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': UA, ...(referer ? { Referer: referer } : {}) } });
    return { status: r.status, loc: r.headers.get('location') || '', text: r.status === 200 ? await r.text() : '' };
  } catch (e) { return { status: 0, loc: '', text: '', err: e.message }; }
}

const out = [];
for (const [seller, subs] of Object.entries(cand)) {
  for (const sub of subs) {
    const base = `https://${sub}.x.yupoo.com`;
    const r = await get(base + '/albums');
    await sleep(700);
    if (sub === "1to1") console.log("DEBUG1to1", r.status, r.loc, r.text.slice(0, 3000).replace(/\s+/g, " "));
    if (r.status !== 200) { console.log(`${seller}\t${sub}\tHTTP ${r.status} ${r.loc}`); continue; }
    const title = (r.text.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    const pw = /password|密码|showpassword|album__password/i.test(r.text) && !/album__main/.test(r.text);
    const albums = [...new Set([...r.text.matchAll(/href="\/albums\/(\d+)\?/g)].map((m) => m[1]))];
    const total = (r.text.match(/(\d+)\s*(?:个相册|albums)/i) || [])[1] || '';
    const pages = (r.text.match(/name="page"[^>]*max="(\d+)"/) || r.text.match(/共\s*(\d+)\s*页/) || [])[1] || '';
    let links = 0;
    for (const id of albums.slice(0, 4)) {
      const a = await get(`${base}/albums/${id}?uid=1`, base + '/albums');
      if (/weidian\.com|taobao\.com|tb\.cn|1688\.com|k\.youshop10\.com/i.test(a.text)) links++;
      await sleep(600);
    }
    const line = `${seller}\t${sub}\tOK\t"${title.trim()}"\talben_s1=${albums.length}\tseiten=${pages}\ttotal=${total}\tpasswort=${pw}\tshoplinks=${links}/${Math.min(4, albums.length)}`;
    console.log(line); out.push(line);
  }
}
await fs.writeFile('yupoo-check.txt', out.join('\n') + '\n');
