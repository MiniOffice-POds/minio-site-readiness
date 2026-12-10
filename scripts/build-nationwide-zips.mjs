// Regenerates NATIONWIDE_ZIPS in src/assessment/core/verdict-range.ts from the vendored Permit Guide engine.
// Shipping is the only quote line that changes with the ZIP. For a given model it depends only on the delivery
// mode (mule, crane, kit; set by the result) and the pod count, and the pod count scales it the same way at every
// ZIP. So for each model and each result the engine maps to a mode, this keeps the ZIP (NNN01, one per ZIP3) with
// the lowest and the one with the highest raw (unrounded) shipping at 1 pod, across every ZIP3 the engine prices.
// On a tie it reuses a ZIP already kept. The parity test in tests/core/verdict-range.test.ts checks the result
// against all 1000 ZIP3s.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { createPricing } = require('../vendor/permit-guide-pricing.js');
const target = fileURLToPath(new URL('../src/assessment/core/verdict-range.ts', import.meta.url));

// Must match MODEL_INPUTS in verdict-range.ts (checked below against the source).
const MODELS = {
  twelve: { model: 'Twelve', sqft: 96, width: 8 },
  sixteen: { model: 'Sixteen', sqft: 160, width: 10 },
  station: { model: 'Station Pod', sqft: 300, width: 10 },
};
const RESULTS = ['U1', 'U2', 'R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7'];

function shippingAt(m, zip, result) {
  const answers = { ...m, qty: 1, extras: [], zip, result, branch: 'permitted' };
  const line = createPricing(answers, { extras: [] }).quoteLines().find((l) => l.label === 'Shipping');
  if (!line) throw new Error(`No shipping line for ${m.model} ${result} ${zip}`);
  return typeof line.amount === 'number' ? line.amount : null;
}

const zips = {};
for (const [id, m] of Object.entries(MODELS)) {
  const keep = new Set();
  for (const result of RESULTS) {
    const priced = [];
    for (let n = 0; n < 1000; n++) {
      const zip = String(n).padStart(3, '0') + '01';
      const v = shippingAt(m, zip, result);
      if (v !== null) priced.push({ zip, v });
    }
    if (priced.length === 0) throw new Error(`No priced ZIP for ${id} ${result}`);
    for (const pick of [Math.min, Math.max]) {
      const best = pick(...priced.map((p) => p.v));
      const ties = priced.filter((p) => p.v === best).map((p) => p.zip);
      keep.add(ties.find((z) => keep.has(z)) ?? ties[0]);
    }
  }
  zips[id] = [...keep].sort();
}

const src = readFileSync(target, 'utf8');
for (const [id, m] of Object.entries(MODELS)) {
  const line = `${id}: { model: '${m.model}', sqft: ${m.sqft}, width: ${m.width} },`;
  if (!src.includes(line)) throw new Error(`MODEL_INPUTS.${id} in verdict-range.ts no longer matches this script`);
}

const header = readFileSync(fileURLToPath(new URL('../vendor/permit-guide-pricing.js', import.meta.url)), 'utf8').split('\n')[0];
const commit = /commit ([0-9a-f]+)/.exec(header)?.[1];
if (!commit) throw new Error('Cannot read source commit from vendor file header');
const date = new Date().toISOString().slice(0, 10);

const lines = Object.entries(zips).map(([id, z]) => `  ${id}: [${z.map((x) => `'${x}'`).join(', ')}],`).join('\n');
const block = `export const NATIONWIDE_ZIPS: Record<ModelId, string[]> = {\n${lines}\n};\nexport const NATIONWIDE_ZIPS_SOURCE = { commit: '${commit}', date: '${date}' };`;

const re = /export const NATIONWIDE_ZIPS: [\s\S]*?export const NATIONWIDE_ZIPS_SOURCE = \{[^}]*\};/;
if (!re.test(src)) throw new Error('Generated block not found in verdict-range.ts');
writeFileSync(target, src.replace(re, block));
console.log(JSON.stringify(zips, null, 2));
