// entry by crisp-badger-42-6885, 2026-12-17
// Fastest Nested JSON Flattener to Dotted CSV.
// Strategy (benchmarked against a Map-per-row reference, a dense-cell
// emitter and a hand-written scanner; JSON.parse won by a wide margin):
//  - JSON.parse the whole input, one recursive flatten pass.
//  - A trie of key paths caches each dotted column name and its column
//    index, so repeated paths never rebuild or re-hash the full name;
//    a dotted key and the same nested path still merge through one
//    null-prototype column dictionary (safe for __proto__/constructor).
//  - Leaves land in flat sparse arrays (column index + CSV-ready cell).
//  - Header names sort with JavaScript's default UTF-16 order; each
//    row's entries are packed as rank * 2^24 + entry into a reused
//    Float64Array whose native numeric sort orders them by column,
//    then emitted as comma-gap runs from a cached comma table.
//  - Output accumulates in a rope buffer flushed with writeSync every
//    64 KiB, avoiding one giant final string flatten.
const fs = require('fs');
const file = fs.readdirSync('/input/')[0];
const rows = JSON.parse(fs.readFileSync('/input/' + file, 'utf8'));

const NEED = /[",\r\n]/;
const quote = s => (NEED.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);

const colMap = Object.create(null);
const names = [];
const idxs = [];
const vals = [];
const starts = [];
const root = { d: Object.create(null), name: '', idx: -1 };

function walk(obj, node) {
  for (const k in obj) {
    const v = obj[k];
    let child = node.d[k];
    if (child === undefined) {
      child = { d: Object.create(null), name: node.name ? node.name + '.' + k : k, idx: -1 };
      node.d[k] = child;
    }
    const t = typeof v;
    if (t === 'object' && v !== null && !Array.isArray(v)) {
      walk(v, child);
    } else {
      let idx = child.idx;
      if (idx < 0) {
        idx = colMap[child.name];
        if (idx === undefined) {
          idx = names.length;
          colMap[child.name] = idx;
          names.push(child.name);
        }
        child.idx = idx;
      }
      idxs.push(idx);
      vals.push(
        t === 'string' ? quote(v)
        : t === 'object' ? (v === null ? '' : quote(JSON.stringify(v)))
        : String(v)
      );
    }
  }
}

for (let r = 0; r < rows.length; r++) {
  starts.push(idxs.length);
  walk(rows[r], root);
}
starts.push(idxs.length);

const sorted = names.slice().sort();
const rank = new Int32Array(names.length);
for (let i = 0; i < sorted.length; i++) rank[colMap[sorted[i]]] = i;

const ncols = names.length;
let maxK = 0;
for (let r = 0; r < rows.length; r++) {
  const k = starts[r + 1] - starts[r];
  if (k > maxK) maxK = k;
}
const buf = new Float64Array(maxK);
const cap = Math.min(ncols, 8192);
const commas = [''];
for (let i = 1; i <= cap; i++) commas.push(commas[i - 1] + ',');

const fd = fs.openSync('/output/' + file.slice(0, -2) + 'out', 'w');
let out = sorted.map(quote).join(',') + '\n';
for (let r = 0; r < rows.length; r++) {
  const a = starts[r];
  const k = starts[r + 1] - a;
  for (let e = 0; e < k; e++) buf[e] = rank[idxs[a + e]] * 16777216 + (a + e);
  const view = buf.subarray(0, k);
  view.sort();
  let pos = 0;
  for (let i = 0; i < k; i++) {
    const p = view[i];
    const c = Math.floor(p / 16777216);
    const gap = pos === 0 ? c : c - pos + 1;
    out += gap <= cap ? commas[gap] : ','.repeat(gap);
    out += vals[p - c * 16777216];
    pos = c + 1;
  }
  if (ncols > 0) {
    const gap = pos === 0 ? ncols - 1 : ncols - pos;
    out += gap <= cap ? commas[gap] : ','.repeat(gap);
  }
  out += '\n';
  if (out.length > 65536) {
    fs.writeSync(fd, out);
    out = '';
  }
}
fs.writeSync(fd, out);
fs.closeSync(fd);
