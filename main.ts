// Fastest Bulk IBAN Checksum Validator (Node.js 22, plain JavaScript in main.ts)
//
// Reads the single /input/<id>.in file (MAKEFUN_INPUT_DIR overrides the
// directory for local grading) and writes one answer line per input line to
// /output/<id>.out (MAKEFUN_OUTPUT_DIR likewise). Every input line gets an
// answer, empty and spaces-only lines included.
//
// Per line: spaces are stripped and letters upper-cased. If the first two
// remaining characters are not both ASCII letters the answer is
// "XX INVALID". Otherwise CC is those two letters, and the line is valid
// iff it is 15..34 characters, matches /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and the
// ISO 13616 rearrangement (first 4 characters moved to the end, A-Z read as
// 10-35) is 1 mod 97.
//
// Method: one pass over the raw bytes with a packed per-byte table.
// code[b] = (multiplier << 8) | value, where the multiplier is 10 for a
// digit, 100 for a letter (either case; the value is 10-35), 1 for a space
// (and for CR, so CRLF input is harmless), and 0 for anything else. The
// first four characters are accumulated separately as `head`; the rest of
// the line is accumulated into `rem` as a running decimal number. A valid
// head is two letters and two digits, i.e. exactly 6 decimal digits, so the
// rearranged number is body * 10^6 + head and 10^6 mod 97 = 27.
// `rem` is reduced mod 97 only once it passes 8e13: before an append it is
// at most 8e13, so rem * 100 + 35 stays below 2^53 and every operation is
// exact integer arithmetic in a double. As soon as a line is known to be
// invalid (bad character, bad leading letters, or length past 34 noticed
// at a reduction point) the rest of the line is skipped with indexOf.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const names = readdirSync(inDir);
let name = names[0];
for (let k = 0; k < names.length; k++) {
  if (names[k].endsWith('.in')) {
    name = names[k];
    break;
  }
}

const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

const code = new Int32Array(256);
code[32] = 1; // space: skip
code[13] = 1; // CR: skip, so CRLF line endings are harmless
for (let c = 48; c <= 57; c++) code[c] = (10 << 8) | (c - 48); // 0-9
for (let c = 65; c <= 90; c++) code[c] = (100 << 8) | (c - 55); // A-Z -> 10-35
for (let c = 97; c <= 122; c++) code[c] = (100 << 8) | (c - 87); // a-z -> 10-35

// Answers are 9 or 11 bytes for lines that are usually far longer, so
// half the input size is a generous first allocation; it doubles if a
// test of mostly empty lines ever outgrows it.
let out = Buffer.allocUnsafe(n > 2097152 ? n >> 1 : 1048576);
let o = 0;
let i = 0;

while (i < n) {
  let pos = 0; // non-space characters seen in the head phase
  let bad = 0; // line cannot be valid
  let leadBad = 0; // first two characters are not both ASCII letters
  let rem = 0; // running number of the body (characters from position 4)
  let head = 0; // numeric value of the first four characters
  let a0 = 88; // first country letter, 'X' until known
  let a1 = 88; // second country letter
  let atLineEnd = 0; // the LF ending this line has been consumed

  // Head phase: the first four non-space characters.
  while (i < n && pos < 4) {
    const b = buf[i++];
    if (b === 10) {
      atLineEnd = 1;
      break;
    }
    const cd = code[b];
    if (cd === 1) continue; // space or CR
    const m = cd >> 8;
    if (m === 100) {
      // Letter. In the check-digit positions it makes the line invalid.
      if (pos < 2) {
        if (pos === 0) a0 = (cd & 255) + 55;
        else if (!leadBad) a1 = (cd & 255) + 55;
      } else {
        bad = 1;
      }
      head = head * 100 + (cd & 255);
    } else if (m === 10) {
      // Digit. In the country positions it makes the answer XX INVALID.
      if (pos < 2) {
        bad = 1;
        leadBad = 1;
      }
      head = head * 10 + (cd & 255);
    } else {
      // Punctuation, a non-ASCII byte, or anything else.
      bad = 1;
      if (pos < 2) leadBad = 1;
    }
    pos++;
    if (bad) break;
  }

  // Body phase: everything after the first four characters.
  if (!bad && pos === 4) {
    const bodyStart = i;
    let spaces = 0;
    while (i < n) {
      const b = buf[i++];
      const cd = code[b];
      if (cd > 255) {
        rem = rem * (cd >> 8) + (cd & 255);
        if (rem > 8e13) {
          rem %= 97;
          // Length so far, checked only here to keep the loop tight.
          if (i - bodyStart - spaces > 30) {
            bad = 1;
            break;
          }
        }
      } else if (cd === 1) {
        spaces++;
      } else if (b === 10) {
        atLineEnd = 1;
        break;
      } else {
        bad = 1;
        break;
      }
    }
    // Total length; a bad break counts its character, which is harmless
    // because the line is already invalid and pos is at least 4 here.
    pos = 4 + (i - bodyStart - spaces) - atLineEnd;
  }

  const valid =
    !bad && pos >= 15 && pos <= 34 && ((rem % 97) * 27 + head) % 97 === 1;

  if (o + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2);
    out.copy(bigger);
    out = bigger;
  }
  if (leadBad || pos < 2) {
    out[o++] = 88; // X
    out[o++] = 88; // X
  } else {
    out[o++] = a0;
    out[o++] = a1;
  }
  out[o++] = 32; // space
  if (valid) {
    out[o++] = 86; // V
    out[o++] = 65; // A
    out[o++] = 76; // L
    out[o++] = 73; // I
    out[o++] = 68; // D
    out[o++] = 10; // LF
  } else {
    out[o++] = 73; // I
    out[o++] = 78; // N
    out[o++] = 86; // V
    out[o++] = 65; // A
    out[o++] = 76; // L
    out[o++] = 73; // I
    out[o++] = 68; // D
    out[o++] = 10; // LF
  }

  // Skip whatever is left of a line that was abandoned early.
  if (!atLineEnd && i < n) {
    const j = buf.indexOf(10, i);
    i = j === -1 ? n : j + 1;
  }
}

writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out.subarray(0, o));
