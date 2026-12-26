/* A second barcode reader, for what the first one (vendor/) loses: a code bent round a can, a little blurred, noisy or
   at an angle, as moving video is. zxing measures the bars along single lines and expects them evenly spaced. This one
   finds which way the bars run, averages along them, lets the code bend, and matches each digit against what its bars
   look like at three amounts of blur. EAN-13 and UPC-A only: pure arithmetic on a grey picture, no library.
   js/scan.js runs it as a Worker, so the camera picture stays smooth; it shares nothing with the other scripts.
   readBars(grey, width, height) → { code, sure, x, y } or null. sure: clear enough to use on its own. Otherwise ask again. */
'use strict';

const readBars = (() => {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const flip = s => [...s].map(c => c === '1' ? '0' : '1').join(''), R = L.map(flip), G = R.map(s => [...s].reverse().join(''));
  const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const BLURS = [0.25, 0.55, 0.85], PER = 3, SPAN = 9;   // three samples a module, over the digit and one module either side
  const norm = v => { let m = 0; for (const x of v) m += x; m /= v.length; let s = 0; for (let i = 0; i < v.length; i++) { v[i] -= m; s += v[i] * v[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < v.length; i++) v[i] /= s; return v; };
  // What a run of modules looks like at a blur: +1 where dark. pad: the modules around it, known for every digit of an EAN.
  const look = (before, s, after, blur) => {
    const all = before + s + after, out = new Float32Array(SPAN * PER), sg = blur * PER, from = (before.length - 1) * PER;
    for (let i = 0; i < out.length; i++) { let a = 0, b = 0; for (let j = Math.max(0, from + i - 9); j <= Math.min(all.length * PER - 1, from + i + 9); j++) { const w = Math.exp(-((j - from - i) ** 2) / (2 * sg * sg)); b += w; if (all[Math.floor(j / PER)] === '1') a += w; } out[i] = a / b; }
    return norm(out);
  };
  // Left digits sit between a bar and a space, right digits between a space and a bar.
  const SETS = BLURS.map(b => ({ left: [...L.map(s => look('01', s, '00', b)), ...G.map(s => look('01', s, '00', b))], right: R.map(s => look('10', s, '11', b)) }));
  // Every wrong reading seen in testing matched its second choice of digit within .07; right ones are mostly clear by .1 or more.
  const FIT = .89, GAP = .09;
  const MOVES = [[1, 0, 0, 0], [1, -1, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  const ENDS = [[-3, 0], [-2, 0], [-1, 0], [0, 1], [1, 0], [2, 1], [92, 1], [93, 0], [94, 1], [95, 0], [96, 0], [97, 0]], MIDDLE = [[45, 0], [46, 1], [47, 0], [48, 1], [49, 0]];

  // A can or a tilted pack bends the code: q moves its middle, c its quarters, in modules.
  const bend = (p, q, c) => { const e = p > 0 && p < 95 ? p * (95 - p) / 2256.25 : 0; return p + e * (q + c * (47.5 - p) / 23.75); };

  // line: darkness along one averaged line. Returns the best reading of it.
  function readLine(line) {
    const n = line.length, sum = new Float64Array(n + 1); for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + line[i];
    const upTo = x => { x = x < 0 ? 0 : x > n ? n : x; const i = x | 0; return sum[i] + (i < n ? (x - i) * line[i] : 0); }, mean = (a, b) => (upTo(b) - upTo(a)) / (b - a);
    // How well the guard bars fit: the two ends first, which most wrong places fail, then the middle at each bend.
    const guard = (x, m, list, q) => { let sx = 0, sy = 0, sxy = 0, sxx = 0; const k = list.length; for (const [p, v] of list) { const at = x + (q ? bend(p, q, 0) : p) * m, y = mean(at + .15 * m, at + .85 * m); sx += v; sy += y; sxy += v * y; sxx += y * y; } const d = (sx - sx * sx / k) * (sxx - sy * sy / k); return d > 1e-6 ? (sxy - sx * sy / k) / Math.sqrt(d) : 0; };
    // A barcode starts where light turns dark and ends where dark turns light: only pairs of such edges are tried.
    const up = [], down = [], d = i => sum[i + 2] - 2 * sum[i] + sum[i - 2]; let big = 0; for (let i = 3; i < n - 3; i++) big = Math.max(big, Math.abs(d(i)));
    for (let i = 3; i < n - 3; i++) { const e = d(i); if (e > big * .1 && e >= d(i - 1) && e > d(i + 1)) up.push(i); else if (-e > big * .1 && e <= d(i - 1) && e < d(i + 1)) down.push(i); }
    const top = []; for (const x of up) for (const y of down) { const m = (y - x) / 95; if (m < 1.1) continue; const ends = guard(x, m, ENDS, 0); if (ends < .5) continue; let g = 0, q = 0; for (let b = -1.8; b < 1.9; b += .3) { const e = guard(x, m, MIDDLE, b); if (e > g) { g = e; q = b; } } if (g > .4) top.push({ x, m, g: ends + g, q }); }
    top.sort((p, q) => q.g - p.g); top.length = Math.min(top.length, 10);
    let best = null; const v = new Float32Array(SPAN * PER);
    const digits = ([x, m, q, c], set) => {
      let total = 0, worst = 1, par = '', out = '';
      for (let d = 0; d < 12; d++) {
        const p = d < 6 ? 3 + d * 7 : 50 + (d - 6) * 7, at = x + bend(p, q, c) * m, u = (x + bend(p + 7, q, c) * m - at) / 7; for (let i = 0; i < v.length; i++) v[i] = mean(at - u + i * u / PER, at - u + (i + 1) * u / PER); norm(v);
        const T = d < 6 ? set.left : set.right; let a = -1, b = -1, w = 0; for (let k = 0; k < T.length; k++) { let c = 0; const t = T[k]; for (let i = 0; i < v.length; i++) c += v[i] * t[i]; if (c > a) { b = a; a = c; w = k; } else if (c > b) b = c; }
        total += a; worst = Math.min(worst, a - b); out += w % 10; if (d < 6) par += w < 10 ? 'L' : 'G';
      }
      return { fit: total / 12, gap: worst, out, par };
    };
    // Only the few likeliest places are worth the fine search.
    const likely = []; for (const t of top) for (const set of SETS) { const at = [t.x, t.m, t.q, 0], r = digits(at, set); if (r.fit > .6) likely.push({ at, r, set }); } likely.sort((p, q) => q.r.fit - p.r.fit);
    for (let { at, r, set } of likely.slice(0, 4)) {
      for (const step of [.4, .2, .1]) for (let go = 0; go < 5; go++) { let moved = false; for (const [dx, dw, dq, dc] of MOVES) for (const z of [step, -step]) { const n = [at[0] + dx * z * at[1], at[1] * (1 + dw * z / 95), at[2] + dq * z, at[3] + dc * z], q = digits(n, set); if (q.fit > r.fit) { r = q; at = n; moved = true; } } if (!moved) break; }
      if (best && r.fit <= best.fit) continue; const first = FIRST.indexOf(r.par); if (first < 0) continue;
      const code = first + r.out; let s = 0; for (let i = 0; i < 13; i++) s += code[i] * (i % 2 ? 3 : 1); if (s % 10) continue;
      best = { code, fit: r.fit, gap: r.gap, mid: at[0] + bend(47.5, at[2], at[3]) * at[1] };
    }
    return best;
  }

  // Which way the bars cross, and where they are: blocks of the picture where every edge points the same way.
  function findBars(g, w, h) {
    const B = Math.max(16, Math.round(Math.min(w, h) / 20)), blocks = [];
    for (let by = 2; by + B < h - 2; by += B) for (let bx = 2; bx + B < w - 2; bx += B) {
      let xx = 0, yy = 0, xy = 0; for (let y = by; y < by + B; y += 2) for (let x = bx; x < bx + B; x++) { const i = y * w + x, a = g[i + 1 - w] + g[i + 1] + g[i + 1 + w] - g[i - 1 - w] - g[i - 1] - g[i - 1 + w], b = g[i + w - 1] + g[i + w] + g[i + w + 1] - g[i - w - 1] - g[i - w] - g[i - w + 1]; xx += a * a; yy += b * b; xy += a * b; }
      const e = xx + yy, c = Math.hypot(xx - yy, 2 * xy); blocks.push({ x: bx + B / 2, y: by + B / 2, xx, yy, xy, s: c * c / (e + 1), a: Math.atan2(2 * xy, xx - yy) / 2 });
    }
    const found = [], used = new Set();
    for (let k = 0; k < 3; k++) {
      const bins = new Float64Array(36); for (const b of blocks) if (!used.has(b)) bins[Math.floor((b.a / Math.PI + .5) * 36) % 36] += Math.sqrt(b.s);
      let p = 0, pv = 0; for (let i = 0; i < 36; i++) { const s = bins[i] + (bins[(i + 1) % 36] + bins[(i + 35) % 36]) * .7; if (s > pv) { pv = s; p = i; } } if (!pv) break;
      const mid = ((p + .5) / 36 - .5) * Math.PI, off = a => Math.abs(((a - mid + Math.PI * 1.5) % Math.PI) - Math.PI / 2), inl = blocks.filter(b => !used.has(b) && off(b.a) < .16);
      const cut = Math.max(...inl.map(b => b.s)) * .12, good = inl.filter(b => b.s >= cut); if (!good.length) break;
      let xx = 0, yy = 0, xy = 0, s = 0, x = 0, y = 0; for (const b of good) { xx += b.xx; yy += b.yy; xy += b.xy; const q = Math.sqrt(b.s); s += q; x += b.x * q; y += b.y * q; } x /= s; y /= s;
      const a = Math.atan2(2 * xy, xx - yy) / 2, c = Math.cos(a), n = Math.sin(a); let v = 0; for (const b of good) v += Math.sqrt(b.s) * ((b.y - y) * c - (b.x - x) * n) ** 2;
      found.push({ a, x, y, tall: Math.sqrt(v / s) }); inl.forEach(b => used.add(b));
    }
    return found;
  }

  return (g, w, h) => {
    const seen = new Map();
    for (const f of findBars(g, w, h)) {
      const c = Math.cos(f.a), s = Math.sin(f.a), half = Math.ceil(Math.hypot(w, h) / 2), avg = Math.max(8, Math.min(24, Math.round(Math.min(w, h) / 40)));
      for (const row of [0, -.45, .45, -.9, .9, -1.35, 1.35]) {
        const ox = f.x - s * row * f.tall, oy = f.y + c * row * f.tall, line = []; let from = null;
        for (let i = -half; i <= half; i++) { let t = 0, k = 0; for (let j = -avg; j <= avg; j++) { const x = ox + c * i - s * j, y = oy + s * i + c * j, xi = x | 0, yi = y | 0; if (x < 0 || y < 0 || xi + 1 >= w || yi + 1 >= h) continue; const fx = x - xi, fy = y - yi, q = yi * w + xi; t += (g[q] * (1 - fx) + g[q + 1] * fx) * (1 - fy) + (g[q + w] * (1 - fx) + g[q + w + 1] * fx) * fy; k++; } if (k > avg) { if (from == null) from = i; line.push(255 - t / k); } }
        if (line.length < 118) continue;
        for (const back of [false, true]) {
          const r = readLine(back ? line.slice().reverse() : line); if (!r || r.fit < FIT || r.gap < GAP) continue; const i = from + (back ? line.length - 1 - r.mid : r.mid);
          const p = seen.get(r.code) || { code: r.code, fit: r.fit, n: 0, x: f.x + c * i, y: f.y + s * i }; p.n++; if (p.n > 1) return { code: p.code, sure: true, x: p.x, y: p.y }; seen.set(r.code, p);
        }
      }
    }
    const one = [...seen.values()].sort((a, b) => b.fit - a.fit)[0]; return one ? { code: one.code, sure: false, x: one.x, y: one.y } : null;
  };
})();
if (typeof document === 'undefined' && typeof postMessage === 'function') onmessage = e => { const { id, grey, w, h } = e.data; postMessage({ id, hit: readBars(grey, w, h) }); };
