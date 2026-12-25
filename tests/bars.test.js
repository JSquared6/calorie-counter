// The second barcode reader (js/bars.js), on drawn pictures of what a phone sees: codes bent round a can, blurred, noisy, small, turned.
import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../js/bars.js', import.meta.url), 'utf8'), readBars = new vm.Script(src + '\nreadBars').runInNewContext({ document: {} });
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], R = s => [...s].map(x => x === '1' ? '0' : '1').join(''), G = s => [...R(s)].reverse().join('');
const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const ean = c => '101' + [...c.slice(1, 7)].map((d, i) => P[c[0]][i] === 'L' ? L[d] : G(L[d])).join('') + '01010' + [...c.slice(7)].map(d => R(L[d])).join('') + '101';
const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
// bits drawn m px a module, turned, with the middle pushed along by `bend` modules, blurred by `blur` modules, with noise
function picture(bits, { m = 4, deg = 0, bend = 0, blur = .4, noise = 12, W = 600, H = 600, seed = 7, tall = 45 } = {}) {
  const g = new Float32Array(W * H), a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), n = bits.length, rnd = random(seed), at = p => p < 0 || p >= n ? 0 : +(bits[Math.floor(p)] === '1');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = ((x - W / 2) * c + (y - H / 2) * s) / m + n / 2, v = Math.abs(-(x - W / 2) * s + (y - H / 2) * c) / m, warp = u > 0 && u < n ? bend * 4 * u * (n - u) / n / n : 0; let ink = 0, w = 0;
    if (v < tall / 2) for (let k = -4; k <= 4; k++) { const q = Math.exp(-k * k / 4); ink += q * at(u - warp + k * blur / 1.5); w += q; }
    g[y * W + x] = 200 - (w ? ink / w : 0) * 150 + (rnd() + rnd() + rnd() - 1.5) * noise * 2;
  }
  return g;
}
const A = '3017620422003', B = '0036000291452';
describe('reading barcodes bent round a can', () => {
  for (const [name, o] of [['flat', {}], ['bent by a whole bar', { bend: 1.1 }], ['bent the other way', { bend: -1.1 }], ['bent, sideways', { bend: 1, deg: 90 }], ['bent, at a slant, upside down', { bend: .8, deg: 215 }], ['small', { m: 2, blur: .2 }], ['blurred and noisy', { blur: .6, noise: 25, bend: .6 }]])
    test(name, () => { for (const code of [A, B]) { const r = readBars(picture(ean(code), o), 600, 600); expect(r && r.code).toBe(code); expect(Math.hypot(r.x - 300, r.y - 300)).toBeLessThan(40); } });
  test('never makes a number up: noise, plain stripes, damaged codes and other kinds of barcode', () => {
    const rnd = random(3), bits = n => Array.from({ length: n }, () => rnd() < .5 ? '1' : '0').join(''), sure = [];
    for (let i = 0; i < 24; i++) {
      const b = i % 4 === 0 ? bits(95) : i % 4 === 1 ? '101' + bits(89) + '101' : i % 4 === 2 ? '10'.repeat(47) + '1' : ean(A).split('').map((x, k) => k > 30 && k < 40 ? '01'[+(rnd() < .5)] : x).join('');
      const r = readBars(picture(b, { deg: i * 23, bend: (i % 5 - 2) * .5, seed: i + 1, noise: 5 + i % 3 * 10 }), 600, 600); if (r && r.code !== A) sure.push([i, r]);
    }
    expect(sure).toEqual([]);
  }, 120000);
});
