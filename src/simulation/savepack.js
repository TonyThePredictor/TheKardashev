// ============================================================
// Saves packed small enough for the browser.
//
// A browser gives a site about 5 million characters of storage. A factory of
// 9,000 buildings is a save of 2.5 million, so the autosave, the copy from
// before a war and the save slots did not all fit. packSave squeezes the JSON
// to about a tenth; unpackSave gives back exactly the same text.
//
// Small saves stay plain JSON, and unpackSave returns anything that is not
// packed as it is, so older saves still load. Loading happens in one go, so
// the packing does too (CompressionStream only works in the background).
//
// Packed: "KDLZ1.<bytes of text>.<bytes packed>." and then 15 bits a character,
// from 0x20 up, which stays clear of the surrogates. The bytes are runs of
// [literal count, match length] in one byte, the literals, then how far back
// the match starts.
// ============================================================
'use strict';
const SAVEPACK = { head: 'KDLZ1.', from: 300000 }; // from: characters of JSON at which a save is packed

function packSave(text, from = SAVEPACK.from) {
  if (text.length < from) return text;
  const src = new TextEncoder().encode(text), n = src.length, out = new Uint8Array(n + (n >> 7) + 64), seen = new Int32Array(1 << 16).fill(-1);
  let o = 0, i = 0, lit = 0;
  const more = v => { for (v -= 15; v >= 255; v -= 255) out[o++] = 255; out[o++] = v; };
  const run = (end, len, back) => {
    const a = end - lit, b = len ? len - 4 : 0;
    out[o++] = (a < 15 ? a : 15) << 4 | (b < 15 ? b : 15);
    if (a >= 15) more(a);
    out.set(src.subarray(lit, end), o); o += a;
    if (!len) return;
    if (b >= 15) more(b);
    while (back > 127) { out[o++] = back & 127 | 128; back >>>= 7; } out[o++] = back;
  };
  while (i + 4 <= n) {
    const h = Math.imul(src[i] | src[i + 1] << 8 | src[i + 2] << 16 | src[i + 3] << 24, 2654435761) >>> 16, j = seen[h];
    seen[h] = i;
    if (j < 0 || src[j] !== src[i] || src[j + 1] !== src[i + 1] || src[j + 2] !== src[i + 2] || src[j + 3] !== src[i + 3]) { i++; continue; }
    let len = 4; while (i + len < n && src[j + len] === src[i + len]) len++;
    run(i, len, i - j); i += len; lit = i;
  }
  run(n, 0);
  // 15 bits to a character
  const chars = new Uint16Array(Math.ceil(o * 8 / 15)); let acc = 0, bits = 0, c = 0;
  for (let k = 0; k < o; k++) { acc = acc << 8 | out[k]; bits += 8; if (bits >= 15) { bits -= 15; chars[c++] = (acc >>> bits & 32767) + 32; acc &= (1 << bits) - 1; } }
  if (bits) chars[c++] = (acc << 15 - bits & 32767) + 32;
  let s = `${SAVEPACK.head}${n}.${o}.`;
  for (let k = 0; k < c; k += 8192) s += String.fromCharCode.apply(null, chars.subarray(k, Math.min(c, k + 8192)));
  return s;
}

// throws on a packed save that is damaged; null (nothing stored) stays null
function unpackSave(s) {
  if (typeof s !== 'string' || !s.startsWith(SAVEPACK.head)) return s;
  const m = /^KDLZ1\.(\d+)\.(\d+)\./.exec(s.slice(0, 40)), bad = () => { throw new Error('This save is damaged.'); };
  if (!m) bad();
  const n = +m[1], size = +m[2], at = m[0].length;
  if (s.length - at !== Math.ceil(size * 8 / 15)) bad();
  const src = new Uint8Array(size + 2), out = new Uint8Array(n); let acc = 0, bits = 0, k = 0;
  for (let i = at; i < s.length; i++) { acc = acc << 15 | s.charCodeAt(i) - 32; bits += 15; while (bits >= 8) { bits -= 8; src[k++] = acc >>> bits & 255; } acc &= (1 << bits) - 1; }
  let i = 0, o = 0;
  const more = () => { let v = 15, b; do { b = src[i++]; v += b; } while (b === 255); return v; };
  while (i < size) {
    const t = src[i++], a = t >> 4 === 15 ? more() : t >> 4;
    if (i + a > size || o + a > n) bad();
    out.set(src.subarray(i, i + a), o); i += a; o += a;
    if (i >= size) break;
    const len = ((t & 15) === 15 ? more() : t & 15) + 4; let back = 0, sh = 0, b;
    do { b = src[i++]; back |= (b & 127) << sh; sh += 7; } while (b > 127);
    if (!back || back > o || o + len > n) bad();
    for (let e = o + len; o < e; o++) out[o] = out[o - back];
  }
  if (o !== n) bad();
  return new TextDecoder().decode(out);
}
