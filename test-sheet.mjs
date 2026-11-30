import { parseSheet } from './import.mjs';
const html = `<table><tr style="height: 59px"><th>8</th><td class="s5">IMAGE</td><td class="s6">PRODUCT</td><td class="s7">LINK</td><td class="s5">PRICE (USD)</td><td class="s5">PRICE (EUR)</td><td class="s7">QC LINK</td></tr>
<tr><th>9</th><td class="s8" colspan="6"><a href="https://www.google.com/url?q=https://m.litbuy.com/pages/register/index?ref%3DH3VSTR&amp;sa=D">SIGN UP LINK FOR COUPONS</a></td></tr>
<tr><th>10</th><td class="s9" colspan="6"><div><img src="https://docs.google.com/sheets-images-rt/ABC" style="x"></div></td></tr>
<tr><th>11</th><td class="s10"></td><td class="s11">Moncler jacket - different colors </td><td class="s12"><a href="https://www.google.com/url?q=https://www.usfans.com/product/1/981278463263?ref%3DH3VSTR&amp;sa=D&amp;source=editors">Link</a></td><td class="s13">$87.90</td><td class="s14"></td><td class="s13"></td></tr>
<tr><th>13</th><td class="s10"></td><td class="s11">Prada Puffer</td><td class="s12"><a href="https://www.google.com/url?q=https://www.usfans.com/product/3/7865489407&amp;sa=D">Link</a></td><td class="s13">$103.81</td><td class="s14">€ 19,36</td><td class="s13"></td></tr>
<tr><th>324</th><td class="s9" colspan="6"><div><img src="https://docs.google.com/sheets-images-rt/DEF"></div></td></tr>
<tr><th>325</th><td class="s10"><div><img src="https://lh3.googleusercontent.com/docsubipk/XYZ" style="w"></div></td><td class="s11">UGG x Chrome Hearts Boots</td><td class="s20"><a href="https://www.google.com/url?q=https://www.usfans.com/product/1/1000638702626?ref%3DH3VSTR&amp;sa=D">Link</a></td><td class="s13">$61.50</td><td class="s14"></td><td class="s13"></td></tr>
<tr><th>1407</th><td class="s0" colspan="6">Yoga Clothes</td></tr>
<tr><th>1408</th><td class="s0" colspan="6">A l o</td></tr>
<tr><th>1409</th><td class="s16"><div><img src="https://lh3.googleusercontent.com/docsubipk/ALO"></div></td><td class="s15">Alo Pants</td><td class="s21"><a href="https://www.google.com/url?q=https://www.usfans.com/product/3/7623024853?ref%3DH3VSTR&amp;sa=D">LINK</a></td><td class="s13">$19.98</td><td class="s13">#WERT!</td><td class="s13">-</td></tr></table>`;
console.log(parseSheet(html, ['Bestseller','Schuhe']));
