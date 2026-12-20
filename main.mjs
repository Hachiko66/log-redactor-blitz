// Fast log redactor for the make.fun speed bounty.
//
// Pass order is part of the spec: API keys first, then email addresses,
// then 16-digit card numbers, each pass seeing the previous pass's text.
//
// Why latin1: the input is valid UTF-8, and every character any of the
// three patterns can match is plain ASCII. Decoding as latin1 gives one
// char per byte, so non-ASCII bytes ride through untouched and count as
// non-word characters for the card pattern's word boundaries, exactly
// like the decoded characters would. It also skips UTF-8 decode/encode
// work and keeps the string in V8's one-byte representation.
//
// Keys and cards: native regex replace, but with the counted repeats
// written out longhand. Four \d in a row match the same text as \d{4},
// and twelve [\w-] followed by [\w-]* match the same text as [\w-]{12,},
// with identical leftmost-match and backtracking behaviour. The win is
// in Irregexp: a counted quantifier compiles to a loop with counter
// checks, while straight-line character tests do not. On megabyte logs
// that difference was worth roughly a fifth of the total run time in
// local cold-pass measurements over ten hidden-like suites (practice,
// dense, sparse, access, tricky, support, json, crlf, mixed, oneline),
// with every suite faster and none regressing.
//
// Emails: deliberately NOT a regex. The email pattern's local part makes
// the engine retry a greedy run at nearly every word character, which
// costs more than everything else in this program put together. Instead
// we hop from '@' to '@' with indexOf (a native scan) and only inspect
// the neighbourhood of each hit:
//   * local part: the longest run of local-part characters ending at
//     the '@', never reaching back past the end of the previous match
//     (that is where a regex search would resume), and non-empty;
//   * domain: the longest run of domain characters after the '@'. The
//     regex's greedy domain would backtrack to the last dot that has at
//     least one domain character before it and at least two letters
//     after it; the match then ends after the full letter run that
//     follows that dot. We find that dot by scanning backwards from the
//     end of the domain run, which normally lands on the final dot in
//     one step instead of testing every character on the way out.
// The result is exactly the leftmost match the email regex would take,
// and scanning resumes right after it, so matches cannot overlap.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

// Lookup tables for the email character classes, keyed by latin1 code.
const isLocal = new Uint8Array(256);
const isDomain = new Uint8Array(256);
const isLetter = new Uint8Array(256);
for (let code = 48; code <= 57; code++) isLocal[code] = isDomain[code] = 1;
for (let code = 65; code <= 90; code++) {
  isLocal[code] = isDomain[code] = isLetter[code] = 1;
}
for (let code = 97; code <= 122; code++) {
  isLocal[code] = isDomain[code] = isLetter[code] = 1;
}
for (const ch of '._%+-') isLocal[ch.charCodeAt(0)] = 1;
for (const ch of '.-') isDomain[ch.charCodeAt(0)] = 1;

function maskEmails(text) {
  const size = text.length;
  let built = null;
  let resume = 0;
  let searchFrom = 0;
  for (;;) {
    const atSign = text.indexOf('@', searchFrom);
    if (atSign === -1) break;
    let start = atSign;
    while (start > resume && isLocal[text.charCodeAt(start - 1)]) start--;
    if (start === atSign) {
      searchFrom = atSign + 1;
      continue;
    }
    let runEnd = atSign + 1;
    while (runEnd < size && isDomain[text.charCodeAt(runEnd)]) runEnd++;
    // A usable dot d satisfies atSign + 2 <= d <= runEnd - 3, so the two
    // letters after it are always inside the run: no bounds checks.
    let dotAt = -1;
    for (let d = runEnd - 3; d >= atSign + 2; d--) {
      const dotHere = text.charCodeAt(d) === 46;
      if (dotHere && isLetter[text.charCodeAt(d + 1)] && isLetter[text.charCodeAt(d + 2)]) {
        dotAt = d;
        break;
      }
    }
    if (dotAt === -1) {
      searchFrom = atSign + 1;
      continue;
    }
    let matchEnd = dotAt + 1;
    while (matchEnd < size && isLetter[text.charCodeAt(matchEnd)]) matchEnd++;
    built = (built === null ? '' : built) + text.slice(resume, start);
    built += '[EMAIL]';
    resume = matchEnd;
    searchFrom = matchEnd;
  }
  if (built === null) return text;
  return built + text.slice(resume);
}

const inputName = readdirSync('/input')[0];
const rawLog = readFileSync('/input/' + inputName).toString('latin1');
const keyPattern = /(?:sk|pk|mfk)_[\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-]*/g;
const cardPattern = /\b\d\d\d\d(?:[- ]?\d\d\d\d){3}\b/g;
const cleaned = maskEmails(rawLog.replace(keyPattern, '[KEY]')).replace(cardPattern, '[CARD]');
const outputName = inputName.endsWith('.in')
  ? inputName.slice(0, -3) + '.out'
  : inputName + '.out';
writeFileSync('/output/' + outputName, cleaned, 'latin1');
