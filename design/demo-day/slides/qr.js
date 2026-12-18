// A QR code for one short address, drawn as SVG with nothing to install.
// Version 3 (29x29), error correction M, byte mode: up to 42 bytes. Follows ISO/IEC 18004 the
// way Project Nayuki's qrcodegen (MIT) lays it out. Chooses the mask with the lowest penalty.
(function () {
  const SIZE = 29, DATA = 44, ECC = 26;
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; };
  function divisor(deg) {
    const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
    for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = mul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = mul(root, 2); }
    return r;
  }
  function remainder(data, div) {
    const r = new Array(div.length).fill(0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
    return r;
  }
  function codewords(text) {
    const bytes = [...new TextEncoder().encode(text)];
    if (bytes.length > 42) throw new Error('too long for this QR');
    const bits = [];
    const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
    put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8));
    put(0, Math.min(4, DATA * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    for (let p = 0xec; data.length < DATA; p ^= 0xec ^ 0x11) data.push(p);
    return data.concat(remainder(data, divisor(ECC)));
  }
  function build(text, mask) {
    const m = [...Array(SIZE)].map(() => new Array(SIZE).fill(false));
    const fn = [...Array(SIZE)].map(() => new Array(SIZE).fill(false));
    const set = (x, y, d) => { m[y][x] = d; fn[y][x] = true; };
    for (let i = 0; i < SIZE; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) set(x, y, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(SIZE - 4, 3); finder(3, SIZE - 4);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(22 + dx, 22 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    // format bits: level M is 00
    const data = mask; let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((data << 10) | rem) ^ 0x5412, bit = (i) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(SIZE - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, SIZE - 15 + i, bit(i));
    set(8, SIZE - 8, true);
    const cw = codewords(text); let i = 0;
    for (let right = SIZE - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < SIZE; v++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? SIZE - 1 - v : v;
        if (!fn[y][x] && i < cw.length * 8) { m[y][x] = ((cw[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }
    const inv = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
      (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0][mask];
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (!fn[y][x] && inv(x, y)) m[y][x] = !m[y][x];
    return m;
  }
  function penalty(m) {
    let p = 0, dark = 0;
    const runs = (line) => { let c = 1; for (let i = 1; i <= line.length; i++) { if (i < line.length && line[i] === line[i - 1]) c++; else { if (c >= 5) p += c - 2; c = 1; } } };
    for (let y = 0; y < SIZE; y++) { runs(m[y]); runs(m.map((r) => r[y])); }
    for (let y = 0; y < SIZE - 1; y++) for (let x = 0; x < SIZE - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    const pat = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], rev = [...pat].reverse();
    const has = (line, at, q) => q.every((b, k) => (line[at + k] ? 1 : 0) === b);
    for (let a = 0; a < SIZE; a++) { const row = m[a], col = m.map((r) => r[a]); for (let k = 0; k + 11 <= SIZE; k++) for (const l of [row, col]) { if (has(l, k, pat)) p += 40; if (has(l, k, rev)) p += 40; } }
    m.forEach((r) => r.forEach((c) => { if (c) dark++; }));
    return p + Math.floor(Math.abs(dark * 20 - SIZE * SIZE * 10) / (SIZE * SIZE)) * 10;
  }
  function matrix(text) {
    let best = null, low = Infinity;
    for (let k = 0; k < 8; k++) { const m = build(text, k), s = penalty(m); if (s < low) { low = s; best = m; } }
    return best;
  }
  function svg(text, ink = '#2c2a33') {
    const m = matrix(text), q = 4, n = SIZE + q * 2; let d = '';
    m.forEach((r, y) => r.forEach((c, x) => { if (c) d += `M${x + q} ${y + q}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" width="100%" height="100%"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="${ink}"/></svg>`;
  }
  const api = { matrix, svg };
  if (typeof window !== 'undefined') window.drawQR = (el, text) => { el.innerHTML = svg(text); };
  if (typeof module !== 'undefined') module.exports = api;
})();
