// Last-Line Deduper: fastest Node 22 dedup (make.fun entry, Node 22, built-ins only).
//
// Keeps one copy of each distinct line, the copy at its LAST occurrence, in
// the order of those last occurrences. Comparison is byte-exact: the input
// is never decoded, so a byte-order mark, trailing blanks, capitals, and
// Unicode composition all keep lines distinct.
//
// Method: walk the input bytes backwards from the end. The first time a line
// is met from behind is its last occurrence, so a line is kept exactly when
// it has not been seen yet on this backward walk. Kept lines are compacted
// in place into the tail of the same buffer (the kept region only ever
// overwrites bytes already scanned), so the answer is one slice of the input
// buffer, written with a single write. No output buffer is allocated and no
// line is ever turned into a string.
//
// Seen lines live in a custom open-addressing hash table: three Int32Arrays
// (hash, offset of the kept copy + 1, length), linear probing, grown at 75%
// load. The hash is FNV-1a over the line's bytes, capped at the last 64
// bytes for very long lines, where the first four bytes, the middle four
// bytes, and the length are mixed in instead of hashing thousands of bytes.
// A candidate match is always confirmed by comparing every byte, so hash
// collisions (the tests plant them for the usual 32-bit hashes) can never
// merge two different lines. Lines of at most two bytes bypass the table
// through direct seen-tables indexed by their bytes, which is where most
// lines in these tests live. Long kept lines are moved with Buffer.copy
// (memmove); short ones with a backward byte loop, which is the safe
// direction because the destination is never before the source.
//
// A run reads the only file in MAKEFUN_INPUT_DIR (fallback /input), named
// <id>.in, and writes MAKEFUN_OUTPUT_DIR/<id>.out (fallback /output).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = readdirSync(inDir);
let name = names[0];
for (let k = 0; k < names.length; k++) {
  if (names[k].endsWith('.in')) { name = names[k]; break; }
}
let buf = readFileSync(inDir + '/' + name);
const outPath = outDir + '/' + name.slice(0, -3) + '.out';
let n = buf.length;

// The brief guarantees a trailing LF; tolerate its absence anyway.
if (n > 0 && buf[n - 1] !== 10) {
  buf = Buffer.concat([buf, Buffer.from([10])]);
  n++;
}

if (n === 0 || buf.indexOf(10) === n - 1) {
  // Empty, or a single line: the input is its own answer.
  writeFileSync(outPath, buf);
} else {
  let cap = 1024;
  while (cap * 8 < n) cap <<= 1;
  let mask = cap - 1, count = 0;
  let hashes = new Int32Array(cap);
  let starts = new Int32Array(cap);
  let lens = new Int32Array(cap);
  const seen1 = new Uint8Array(256);
  const seen2 = new Uint8Array(65536);
  let seen0 = 0;
  let write = n, end = n;

  while (end > 0) {
    // Scan this line backwards, hashing its last up-to-64 bytes.
    let i = end - 2, h = 0x811c9dc5 | 0;
    const limit = end > 65 ? end - 66 : -1;
    while (i > limit) {
      const b = buf[i];
      if (b === 10) break;
      h = Math.imul(h ^ b, 16777619);
      i--;
    }
    if (i >= 0 && buf[i] !== 10) {
      // Longer than 64 bytes: find its start without hashing the rest.
      while (i >= 0 && buf[i] !== 10) i--;
    }
    const start = i + 1, len = end - 1 - start;

    if (len <= 2) {
      let dup;
      if (len === 2) {
        const idx = buf[start] * 256 + buf[start + 1];
        dup = seen2[idx]; seen2[idx] = 1;
      } else if (len === 1) {
        const idx = buf[start];
        dup = seen1[idx]; seen1[idx] = 1;
      } else {
        dup = seen0; seen0 = 1;
      }
      if (!dup) {
        write -= len + 1;
        for (let j = len - 1; j >= 0; j--) buf[write + j] = buf[start + j];
        buf[write + len] = 10;
      }
      end = start;
      continue;
    }

    if (len > 64) {
      const fp = buf[start] | (buf[start + 1] << 8) | (buf[start + 2] << 16) | (buf[start + 3] << 24);
      const mid = start + (len >> 1);
      const mp = buf[mid] | (buf[mid + 1] << 8) | (buf[mid + 2] << 16) | (buf[mid + 3] << 24);
      h = (h ^ Math.imul(fp, 2246822519) ^ Math.imul(mp ^ len, 3266489917)) | 0;
    }

    let slot = Math.imul(h ^ (h >>> 16), 2654435761) & mask, dup = false;
    for (;;) {
      const cs = starts[slot];
      if (cs === 0) break;
      if (hashes[slot] === h && lens[slot] === len) {
        const c = cs - 1;
        let j = 0;
        while (j < len && buf[c + j] === buf[start + j]) j++;
        if (j === len) { dup = true; break; }
      }
      slot = (slot + 1) & mask;
    }

    if (!dup) {
      write -= len + 1;
      if (len > 32) buf.copy(buf, write, start, start + len);
      else for (let j = len - 1; j >= 0; j--) buf[write + j] = buf[start + j];
      buf[write + len] = 10;
      hashes[slot] = h;
      starts[slot] = write + 1;
      lens[slot] = len;
      if (++count > cap * 0.75) {
        const oH = hashes, oS = starts, oL = lens, oldCap = cap;
        cap <<= 1; mask = cap - 1;
        hashes = new Int32Array(cap);
        starts = new Int32Array(cap);
        lens = new Int32Array(cap);
        for (let s = 0; s < oldCap; s++) {
          const cs = oS[s];
          if (cs === 0) continue;
          const oh = oH[s];
          let ns = Math.imul(oh ^ (oh >>> 16), 2654435761) & mask;
          while (starts[ns] !== 0) ns = (ns + 1) & mask;
          hashes[ns] = oh; starts[ns] = cs; lens[ns] = oL[s];
        }
      }
    }
    end = start;
  }

  writeFileSync(outPath, buf.subarray(write));
}
