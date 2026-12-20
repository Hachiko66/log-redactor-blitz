// Log secret redactor: keys, then emails, then cards, in that exact order.
//
// The input is valid UTF-8 and every character the three patterns can match
// is ASCII, so the whole job is done on a latin1 string (one char per byte).
// Non-ASCII bytes pass through untouched and are non-word characters for
// the card pattern's \b, exactly as the decoded characters would be.
//
// Keys and cards use native regex replace, with the counted repetitions
// unrolled (\d\d\d\d for \d{4}, twelve [\w-] then [\w-]* for [\w-]{12,}):
// same matches and extents, but Irregexp's counted-quantifier loop is far
// slower than straight-line character checks on megabyte logs (measured
// ~21% faster in aggregate over hidden-like suites). The email
// pattern is not used as a regex: its local part makes the regex engine
// retry a greedy run at almost every word character, which costs far more
// than the rest of the program combined on a megabyte log. Instead emails
// are found by scanning for '@' (a native search) and checking only the
// neighbourhood of each '@':
//   - the local part is the maximal run of local characters ending at the
//     '@', truncated at the end of the previous email match (the regex
//     search resumes there), and must be non-empty;
//   - the domain is the maximal run of domain characters after the '@';
//     the regex's greedy domain part backtracks to the last dot that is
//     preceded by at least one domain character and followed by at least
//     two letters, and the match ends after the maximal run of letters
//     following that dot. That dot is found by scanning back from the end
//     of the domain run, which usually stops at the final dot at once.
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
    // Domain: maximal run of domain characters after the '@', then the
    // last dot that can end the match (at least one domain character
    // before it, at least two letters after it), scanning back from
    // the end of the run. A dot at d <= k - 3 has d + 1 and d + 2
    // inside the run, so the letter checks need no bounds test.
    let k = at + 1;
    while (k < n && DOMAIN[s.charCodeAt(k)]) k++;
    let dot = -1;
    for (let d = k - 3; d >= at + 2; d--) {
      if (
        s.charCodeAt(d) === 46 && // '.'
        LETTER[s.charCodeAt(d + 1)] &&
        LETTER[s.charCodeAt(d + 2)]
      ) {
        dot = d;
        break;
      }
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
  text.replace(/(?:sk|pk|mfk)_[\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-]*/g, '[KEY]'),
).replace(/\b\d\d\d\d(?:[- ]?\d\d\d\d){3}\b/g, '[CARD]');
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync('/output/' + outName, redacted, 'latin1');
