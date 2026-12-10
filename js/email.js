// Pure email cleanup (no DOM): an address as typed, pasted or filled in by autofill, made plain before it is
// checked or sent. Full-width characters from CJK keyboards (＠, ．, ｇ) become ASCII; spaces and invisible
// characters (zero-width, direction marks) go; letters become lower case.

var INVISIBLE = /[\s\p{Cf}]/gu; // spaces, and format characters: zero-width, direction marks, soft hyphen, BOM
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cleanEmail(raw) {
  return String(raw == null ? '' : raw).normalize('NFKC').replace(INVISIBLE, '').toLowerCase();
}

export function isEmail(address) {
  return EMAIL_RE.test(address);
}
