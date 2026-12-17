# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun · u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/lolsjjj/makefun-json-flattener-20261217/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/lolsjjj/makefun-json-flattener-20261217/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the make.fun bounty "Fastest Nested JSON Flattener to Dotted CSV":
flatten a JSON array of objects into a CSV table whose columns are the
dotted paths of every leaf field, sorted in JavaScript's default UTF-16
string order. Nested plain objects flatten with `.` keys, arrays stay as
compact JSON strings, null and missing fields are empty cells, and fields
containing a comma, quote, LF or CR are RFC 4180 quoted. Least CPU time wins.

## Approach

Benchmarking showed a hand-written JSON scanner loses badly to V8's
`JSON.parse`, so the entry is built around it:

- One recursive flatten pass over the parsed rows.
- A trie of key paths caches each dotted column name and its column
  index, so repeated paths never rebuild or re-hash the full name.
  A dotted key (`"a.b"`) and the same nested path (`a: {b: ...}`) still
  merge into one column through a null-prototype column dictionary,
  which is also safe for keys like `__proto__` and `constructor`.
- Leaves land in flat sparse arrays (column index + CSV-ready cell);
  strings are quoted only when needed, numbers and booleans use
  `String(v)` (identical to `JSON.stringify` for JSON numbers), arrays
  use `JSON.stringify`.
- Each row's entries are packed as `rank * 2^24 + entryIndex` into a
  reused `Float64Array`; its native numeric sort orders them by sorted
  column rank, and the row is emitted as comma-gap runs from a cached
  comma table — no dense per-row cell array, which matters on wide
  sparse tables (hundreds of columns, a handful of fields per row).
- Output accumulates in a rope buffer flushed with `writeSync` every
  64 KiB, avoiding one giant final string flatten.

## Verification

- All 5 public examples (including the 812 KB practice case, 1008 rows,
  912 columns) match the reference output byte for byte.
- 301 randomized fuzz cases against an independent reference flattener:
  dotted/comma/quote/emoji/`__proto__` keys, escapes, control characters,
  exponent-form numbers, empty objects/arrays, 32-level nesting, and a
  5000-column row.
- In-process benchmarks on practice-like and hidden-test-shaped data
  (log, wide sparse, arrays, deep nesting, numbers, text): roughly
  1.4x faster than a dense-cell emitter and 1.5-3x faster than a
  Map-per-row reference on wide sparse tables.

## Run

Node.js 22, standard library only. Reads the single file in `/input`,
writes the corresponding `.out` file in `/output`:

    node main.ts

## License

MIT
