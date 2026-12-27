# Last-Line Deduper: fastest Node 22 dedup

[![make.fun · u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/Joppy26/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/Joppy26/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)

Bounty: https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133

Keeps exactly one copy of each distinct input line, the copy at its last
occurrence, in the order of those last occurrences. Comparison is byte-exact:
no decoding, no normalization, so lines differing only in a byte-order mark,
trailing blanks, capitals, or Unicode composition stay distinct.

The program walks the input bytes backwards from the end (the first time a
line is met from behind is its last occurrence) and compacts kept lines in
place into the tail of the same buffer, so the answer is one slice written
with a single write and no line is ever decoded into a string. Lines of at
most two bytes are tracked in direct seen-tables indexed by their bytes.
Other lines go into a custom open-addressing hash table (three
`Int32Array`s: hash, kept copy's offset, length; linear probing, grown at
75% load). The hash is FNV-1a over the line's bytes, capped at the last 64
bytes for very long lines, where the first four bytes, the middle four
bytes, and the length are mixed in instead. A candidate match is always
confirmed by comparing every byte, so hash collisions can never merge two
different lines. Only `node:fs` is imported.

## Run

```sh
mkdir -p in out
cp some-test.in in/
MAKEFUN_INPUT_DIR=in MAKEFUN_OUTPUT_DIR=out node main.ts
cat out/some-test.out
```

With no environment set it reads the only file in `/input` and writes the
matching `.out` file in `/output`, as the grader runs it. Node 22,
built-in modules only.
