// Log secret redactor: keys, then emails, then cards, in that exact order.
//
// The input is valid UTF-8 and every character the three patterns can match
// is ASCII, so the whole job is done on a latin1 string (one char per byte).
// Non-ASCII bytes pass through untouched and are non-word characters for
// the card pattern's \b, exactly as the decoded characters would be.
//
// Keys and cards use native regex replace, which is fast for them. The
// email pattern is not used as a regex: its local part makes the regex
// engine retry a greedy run at almost every word character, which costs
// far more than the rest of the program combined on a megabyte log.
// Instead emails are found by scanning for '@' (a native search) and
// checking only the neighbourhood of each '@':
//   - the local part is the maximal run of local characters ending at
//     the '@', truncated at the end of the previous email match (the
//     regex search resumes there), and must be non-empty;
//   - the domain is the maximal run of domain characters after the '@';
//     the regex's greedy domain part backtracks to the last dot that is
//     preceded by at least one domain character and followed by at
//     least two letters, and the match ends after the maximal run of
//     letters following that dot.
// That is exactly the leftmost match the email regex would take, and the
// scan resumes right after it, so matches never overlap.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

// Character classes of the email pattern, indexed by latin1 code.
const LOCAL = new Uint8Array(256); // [A-Za-z0-9._%+-]
const DOMAIN = new Uint8Array(256); // [A-Za-z0-9.-]
const LETTER = new Uint8Array(256); // [A-Za-z]
for (let c = 48; c <= 57; c++) LOCAL[c] = DOMAIN[c] = 1; // 0-9
for (let c = 65; c <= 90; c++) LOCAL[c] = DOMAIN[c] = LETTER[c] = 1; // A-Z
for (let c = 97; c <= 122; c++) LOCAL[c] = DOMAIN[c] = LETTER[c] = 1; // a-z
for (const ch of '._%+-') LOCAL[ch.charCodeAt(0)] = 1;
for (const ch of '.-') DOMAIN[ch.charCodeAt(0)] = 1;

function redactEmails(s) {
  let out = null; // rope of finished pieces, built only if an email is found
  let last = 0; // end of the previous email match; search resumes here
  let pos = 0; // where to look for the next '@'
  const n = s.length;
  for (;;) {
    const at = s.indexOf('@', pos);
    if (at < 0) break;
    // Local part: maximal run of local characters ending at the '@',
    // not reaching back before the previous match.
    let i = at;
    while (i > last && LOCAL[s.charCodeAt(i - 1)]) i--;
    if (i === at) {
      pos = at + 1;
      continue;
    }
    // Domain: maximal run of domain characters after the '@', keeping
    // the last dot that can end the match (at least one domain
    // character before it, at least two letters after it).
    let dot = -1;
    let k = at + 1;
    while (k < n && DOMAIN[s.charCodeAt(k)]) {
      if (
        s.charCodeAt(k) === 46 && // '.'
        k >= at + 2 &&
        k + 2 < n &&
        LETTER[s.charCodeAt(k + 1)] &&
        LETTER[s.charCodeAt(k + 2)]
      ) {
        dot = k;
      }
      k++;
    }
    if (dot < 0) {
      pos = at + 1;
      continue;
    }
    // The match ends after the maximal run of letters after that dot.
    let e = dot + 1;
    while (e < n && LETTER[s.charCodeAt(e)]) e++;
    out = (out === null ? '' : out) + s.slice(last, i);
    out += '[EMAIL]';
    last = e;
    pos = e;
  }
  if (out === null) return s;
  return out + s.slice(last);
}

const name = readdirSync('/input')[0];
const text = readFileSync('/input/' + name).toString('latin1');
const redacted = redactEmails(
  text.replace(/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]'),
).replace(/\b\d{4}(?:[- ]?\d{4}){3}\b/g, '[CARD]');
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync('/output/' + outName, redacted, 'latin1');
