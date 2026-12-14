// Vendored from github.com/fedserrano96-ai/minio-quoting-tool, commit 83d41b2 (result.js). Do not edit.
/* The guide's result tree as a pure function, so the Readiness Assessment can price exactly what the guide quotes.
   It mirrors three things in this repo, and a change to any of them must change both sides:
   - index.html's permitted tree (s-q-clearance .. s-q-distance-b, the data-result attributes),
   - app.js check-next's on-site rules (plumbing at any size, or over 200 sq ft, goes to on-site assembly, R0),
   - app.js evaluate() (DIY: fits / turns / power / far / heavy over 250 sq ft).
   The trailer (T1) is a client choice the assessment never makes, so it is never returned.
   Returns 'R0'..'R7' or 'U1'/'U2', or null when the DIY branch would send the client to s-diy-permit (no DIY price). */
(function (root) {
var PLUMBING = ['1/2 bath', '3/4 bath', 'Kitchenette'];

function resultFor(input) {
  var i = input || {};
  if (i.branch !== 'permitted' && i.branch !== 'diy') throw new Error('resultFor: missing branch');
  if (typeof i.sqft !== 'number' || !isFinite(i.sqft)) throw new Error('resultFor: missing sqft');
  ['clearance', 'turns', 'power', 'distance'].forEach(function (k) {
    if (i[k] !== 'yes' && i[k] !== 'no') throw new Error('resultFor: missing ' + k);
  });
  if (!Array.isArray(i.extras)) throw new Error('resultFor: extras must be an array');
  var extras = i.extras;
  var fits = i.clearance === 'yes', turns = i.turns === 'yes', power = i.power === 'yes', far = i.distance === 'yes';

  if (i.branch === 'permitted') {
    // A bath or a kitchenette with a sink: flat pack kit, assembled on site, building permit (Fred, 2026-12-14).
    if (extras.some(function (x) { return PLUMBING.indexOf(x) !== -1; })) return 'R0';
    if (i.sqft > 200) return 'R0';
    if (fits) {
      if (!turns) return 'R1';
      return power ? 'R2' : far ? 'R3' : 'R4';
    }
    return power ? 'R5' : far ? 'R6' : 'R7';
  }

  // DIY: plumbing needs a permit, so there is no DIY price
  if (extras.some(function (x) { return PLUMBING.indexOf(x) !== -1; })) return null;
  if (fits && !turns) return 'U1';
  if (power || far || i.sqft > 250) return null;
  return 'U2';
}

if (typeof module !== 'undefined' && module.exports) module.exports = { resultFor: resultFor };
else root.resultFor = resultFor;
})(typeof window !== 'undefined' ? window : globalThis);
