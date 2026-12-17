# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/maelaozera/bulk-iban-validator/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/maelaozera/bulk-iban-validator/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Validates bulk IBAN candidates with the ISO 13616 mod-97 checksum, as fast
as possible in pure Node.js. Entry for the make.fun bounty above.

## How it runs

The program is `main.ts` (plain JavaScript; Node.js 22 runs it directly as
`node main.ts`). It reads the single test file `/input/<id>.in` — one
candidate IBAN per line — and writes one answer per input line to
`/output/<id>.out`:

- spaces are stripped and letters upper-cased first;
- if the first two remaining characters are not both ASCII letters, the
  answer is `XX INVALID` (empty and spaces-only lines included);
- otherwise the answer is `<CC> VALID` or `<CC> INVALID`, where `CC` is
  those two letters and validity means length 15–34, the pattern
  `^[A-Z]{2}\d{2}[A-Z0-9]+$`, and the rearranged number (first four
  characters moved to the end, `A`–`Z` read as 10–35) being 1 mod 97.

For local runs the directories can be overridden with the
`MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` environment variables, which
is how the kit's local grader hands over its example cases:

```sh
mkdir -p in out
printf 'GB82 WEST 1234 5698 7654 32\nDE89 3704 0044 0532 0130 01\n12345\n' > in/sample.in
MAKEFUN_INPUT_DIR=in MAKEFUN_OUTPUT_DIR=out node main.ts
cat out/sample.out
# GB VALID
# DE INVALID
# XX INVALID
```

## Approach

One pass over the raw input bytes, no regular expressions, no per-line
strings, no `BigInt`:

- A packed per-byte table maps each byte to `(multiplier << 8) | value`:
  multiplier 10 for a digit, 100 for a letter of either case (value
  10–35), 1 for a space, 0 for anything else. Classification, case
  folding, and the decimal append are a single table lookup.
- The first four characters accumulate separately as `head`; the rest of
  the line accumulates as a running decimal number `rem`. A valid head
  is two letters and two digits — exactly six decimal digits — so the
  rearranged number is `body * 10^6 + head`, and `10^6 mod 97 = 27`.
- `rem` is reduced mod 97 only once it passes 8e13. Before an append it
  is at most 8e13, so `rem * 100 + 35` stays below 2^53 and all
  arithmetic is exact in a double; a typical line needs only a few
  reductions instead of one per character.
- As soon as a line is known invalid — a bad character, non-letter
  leading characters, a letter in the check digits, or length past 34
  (noticed at a reduction point) — the rest of the line is skipped with
  `Buffer.indexOf`, which scans in native code.
- Answers are written byte by byte into one preallocated buffer and
  written out with a single `writeFileSync`.

## Notes

- No country list or per-country length is checked, exactly as the brief
  specifies: a line beginning `XX` can be `XX VALID`, and check digits
  `00`, `01`, or `99` pass whenever the checksum does.
- CR bytes are skipped like spaces, so CRLF input is harmless; tabs and
  non-ASCII letters are not ASCII letters or digits and make a line
  invalid (or `XX INVALID` when they come first).
- The last input line does not need a trailing LF.

## License

MIT — see [LICENSE](LICENSE).
