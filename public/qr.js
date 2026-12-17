/* Tiny QR code generator for Buzzer invite links.
   Byte mode, error-correction level M, versions 1-10 (up to 213 characters of UTF-8).
   window.qrMatrix(text) -> array of rows of booleans (true = dark)
   window.qrSvg(text, { size, quiet, fg, bg, hole }) -> <svg> markup (hole = leave a square gap in the middle for a logo) */
(function () {
  // [dataCodewordsPerBlock for each block group], ecCodewordsPerBlock  (level M)
  const EC_M = [null,
    { ec: 10, g: [[1, 16]] }, { ec: 16, g: [[1, 28]] }, { ec: 26, g: [[1, 44]] }, { ec: 18, g: [[2, 32]] }, { ec: 24, g: [[2, 43]] },
    { ec: 16, g: [[4, 27]] }, { ec: 18, g: [[4, 31]] }, { ec: 22, g: [[2, 38], [2, 39]] }, { ec: 22, g: [[3, 36], [2, 37]] }, { ec: 26, g: [[4, 43], [1, 44]] }];
  const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  const EXP = new Array(512), LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsRemainder(data, n) {
    let gen = [1];
    for (let i = 0; i < n; i++) { const next = new Array(gen.length + 1).fill(0); for (let j = 0; j < gen.length; j++) { next[j] ^= gen[j]; next[j + 1] ^= mul(gen[j], EXP[i]); } gen = next; }
    const rem = new Array(n).fill(0);
    for (const b of data) { const f = b ^ rem.shift(); rem.push(0); if (f) for (let i = 0; i < n; i++) rem[i] ^= mul(gen[i + 1], f); }
    return rem;
  }
  const dataCapacity = v => { const s = EC_M[v]; return s.g.reduce((a, [n, k]) => a + n * k, 0); };
  const bch = (value, poly, bits) => { let r = value << bits; const top = poly.toString(2).length - 1; for (let i = r.toString(2).length - 1; i >= top; i--) if ((r >> i) & 1) r ^= poly << (i - top); return (value << bits) | r; };

  function encode(text, forceMask) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let ver = 0;
    for (let v = 1; v <= 10; v++) { const bitsNeeded = 4 + (v < 10 ? 8 : 16) + bytes.length * 8; if (bitsNeeded <= dataCapacity(v) * 8) { ver = v; break; } }
    if (!ver) throw new Error('Text too long for QR');
    const size = ver * 4 + 17, cap = dataCapacity(ver), bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    const words = []; for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; words.length < cap; pad ^= 0xec ^ 0x11) words.push(pad);
    // split into blocks, add error correction, interleave
    const spec = EC_M[ver], blocks = []; let p = 0;
    for (const [n, k] of spec.g) for (let i = 0; i < n; i++) { const d = words.slice(p, p + k); p += k; blocks.push({ d, e: rsRemainder(d, spec.ec) }); }
    const out = [], maxD = Math.max(...blocks.map(b => b.d.length));
    for (let i = 0; i < maxD; i++) blocks.forEach(b => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < spec.ec; i++) blocks.forEach(b => out.push(b.e[i]));
    const stream = []; out.forEach(w => put8(w)); function put8(w) { for (let i = 7; i >= 0; i--) stream.push((w >> i) & 1); }

    // matrix with function-pattern map
    const m = Array.from({ length: size }, () => new Array(size).fill(false)), fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (r, c, dark) => { m[r][c] = dark; fn[r][c] = true; };
    const finder = (r0, c0) => { for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) { const r = r0 + dr, c = c0 + dc; if (r < 0 || c < 0 || r >= size || c >= size) continue; const ring = Math.max(Math.abs(dr - 3), Math.abs(dc - 3)); set(r, c, ring !== 2 && ring !== 4); } };
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
    for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const al = ALIGN[ver];
    for (const r of al) for (const c of al) { if ((r === 6 && c === 6) || (r === 6 && c === al[al.length - 1]) || (r === al[al.length - 1] && c === 6)) continue; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1); }
    set(size - 8, 8, true);                                   // dark module
    for (let i = 0; i < 9; i++) { if (!fn[8][i]) set(8, i, false); if (!fn[i][8]) set(i, 8, false); }   // reserve format areas
    for (let i = 0; i < 8; i++) { set(8, size - 1 - i, false); set(size - 1 - i, 8, false); }
    set(size - 8, 8, true);
    if (ver >= 7) { const info = bch(ver, 0x1f25, 12); for (let i = 0; i < 18; i++) { const dark = ((info >> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3); set(b, a, dark); set(a, b, dark); } }

    // place data (zig-zag)
    const cells = []; let up = true;
    for (let col = size - 1; col > 0; col -= 2) { if (col === 6) col--; for (let i = 0; i < size; i++) { const r = up ? size - 1 - i : i; for (const c of [col, col - 1]) if (!fn[r][c]) cells.push([r, c]); } up = !up; }
    const MASKS = [(r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
    const build = mask => {
      const g = m.map(row => row.slice());
      cells.forEach(([r, c], i) => { const bit = i < stream.length ? stream[i] === 1 : false; g[r][c] = bit !== MASKS[mask](r, c); });
      const fmt = bch((0 << 3) | mask, 0x537, 10) ^ 0x5412;      // level M = 00
      const f = i => ((fmt >> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) g[i][8] = f(i); g[7][8] = f(6); g[8][8] = f(7); g[8][7] = f(8); for (let i = 9; i < 15; i++) g[8][14 - i] = f(i);
      for (let i = 0; i < 8; i++) g[8][size - 1 - i] = f(i); for (let i = 8; i < 15; i++) g[size - 15 + i][8] = f(i);
      g[size - 8][8] = true;
      return g;
    };
    const penalty = g => {
      let s = 0;
      for (let pass = 0; pass < 2; pass++) for (let a = 0; a < size; a++) {
        let run = 1; for (let b = 1; b < size; b++) { const cur = pass ? g[b][a] : g[a][b], prev = pass ? g[b - 1][a] : g[a][b - 1]; if (cur === prev) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; }
      }
      for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) if (g[r][c] === g[r][c + 1] && g[r][c] === g[r + 1][c] && g[r][c] === g[r + 1][c + 1]) s += 3;
      const pat = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], rev = pat.slice().reverse();
      for (let pass = 0; pass < 2; pass++) for (let a = 0; a < size; a++) for (let b = 0; b <= size - 11; b++) { let m1 = true, m2 = true; for (let k = 0; k < 11; k++) { const v = (pass ? g[b + k][a] : g[a][b + k]) ? 1 : 0; if (v !== pat[k]) m1 = false; if (v !== rev[k]) m2 = false; } if (m1) s += 40; if (m2) s += 40; }
      let dark = 0; g.forEach(row => row.forEach(v => { if (v) dark++; })); s += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
      return s;
    };
    if (forceMask != null) return build(forceMask);
    let best = null, bestS = Infinity; for (let k = 0; k < 8; k++) { const g = build(k), sc = penalty(g); if (sc < bestS) { bestS = sc; best = g; } }
    return best;
  }

  window.qrMatrix = encode;
  window.qrSvg = function (text, o = {}) {
    const g = encode(text), n = g.length, q = o.quiet ?? 2, tot = n + q * 2, fg = o.fg || '#000', bg = o.bg || '#fff';
    const hole = o.hole ? Math.ceil(n * o.hole) | 1 : 0, h0 = Math.floor((n - hole) / 2);
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (g[r][c] && !(hole && r >= h0 && r < h0 + hole && c >= h0 && c < h0 + hole)) d += `M${c + q} ${r + q}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tot} ${tot}" width="${o.size || 220}" height="${o.size || 220}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${tot}" height="${tot}" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
  };
})();
