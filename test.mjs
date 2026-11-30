import { parseTotalPages, parseAlbumList, parseAlbumDescription, parsePriceCny, cleanName, brandFrom } from './import.mjs';
const listHtml = `<a class="showheader__link" href="/categories/4642719">AJ</a><a
  class="album3__main" data-album-id="4642719-264821335" title="250Y【5A Batch】J5 JF7746-001 36-47" href="/albums/264821335?uid=1&isSubCate=false&referrercate=4642719">
  <img alt="" data-origin-src="https://photo.yupoo.com/yolo66/3c4e3e04eb/medium.jpg"><img data-origin-src="https://photo.yupoo.com/yolo66/3c4e3e04eb/square.jpg"></a>
  <a class="pagination__button " href="/albums?page&#x3D;3"></a><span>insgesamt 17 Seiten</span>`;
const desc = `<div class="showalbumheader__gallerysubtitle htmlwrap__main">YOLO02
 Link1：<a href="https://x.yupoo.com/external?url=https%253A%252F%252Fk.youshop10.com%252F2PYxPuYR">https://k.youshop10.com/2PYxPuYR</a>
 Link2：<a href="x">https://k.youshop10.com/X-vIqGaD</a></div>`;
console.log(parseTotalPages(listHtml));
console.log(parseAlbumList(listHtml));
console.log(parseAlbumDescription(desc));
const ex = new RegExp("\\b(a?j|air ?jordan) ?1(?![0-9])|倒[勾钩]","i");
for (const t of ['¥330 【DG Batch】 Air Jordan 1 DM7866-162倒勾 3.0 反转摩卡36-47','390Y【原厂版】J1 RETRO HIGH OG 40-48.5 DZ5485-612','290Y【KZ Batch】J11 IV7639-100 40-47.5','410Y【GX Batch】 Air Jordan 3 40-48.5 IF4396-001','310Y 【原厂 Batch】J4  HV0823-002 40-47.5','B145/1250'])
  console.log(ex.test(t) ? 'RAUS ' : 'drin ', '|', cleanName(t,'',''), '|', parsePriceCny(t));
console.log(cleanName('A936/550','B30 Countdown Sneaker Weidian ⬇️ https://k.youshop10.com/Uxbmx6aK',brandFrom('▶ 𝐃𝕀𝕀𝐎ℝ')));
console.log(cleanName('B233/650',"America's Cup - patent leather weidian ⬇️ https://k",brandFrom('▶ 𝐏𝐑𝐀𝐃𝐀𝐀')));
console.log(cleanName('B124/500','H* Bouncing weidian ⬇️ https://k',brandFrom('▶ 𝐇𝐄𝐑𝐌𝐄𝐄𝐒')));
console.log(cleanName('A223/600','lp summer walk zzztopxx & acme co. made weidian ⬇️',brandFrom('▶ 𝐋𝐎𝐑𝐎𝐎 𝐏𝐈𝐀𝐍𝐀𝐀𝐀')));
console.log(cleanName('B075/600','OFFWHITE BE RIGHT BLACK Weidian ⬇️',brandFrom('▶𝙊𝙁𝙁𝙁 - 𝙒𝙃𝙄𝙏𝙀𝙀𝙀')));
