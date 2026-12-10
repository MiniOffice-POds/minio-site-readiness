// Regenerates NATIONWIDE_ZIPS in src/assessment/core/verdict-range.ts from the vendored Permit Guide engine.
// Only shipping varies by ZIP, and only by delivery mode (mule, crane, kit) and pod count, so for each model it
// keeps the ZIP (NNN01, one per ZIP3) with the lowest low and the one with the highest high for one scenario
// per mode, with and without a bath, at 1 and 2 pods. The parity test in tests/core/verdict-range.test.ts
// checks the result against all 1000 ZIP3s; if it fails, add the scenario that breaks it here.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const target = fileURLToPath(new URL('../src/assessment/core/verdict-range.ts', import.meta.url));

const bundled = await build({
  entryPoints: [target], bundle: true, write: false, format: 'cjs', platform: 'node', logLevel: 'silent',
});
const mod = { exports: {} };
new Function('module', 'exports', 'require', bundled.outputFiles[0].text)(mod, mod.exports, () => {
  throw new Error('verdict-range.ts bundle must not require anything');
});
const { verdictRange, MODEL_INPUTS } = mod.exports;

// One scenario per delivery mode: mule (U1 / R1), crane (U2 / R4), kit (R2; the Station is always R0 when permitted).
const MODES = [
  { clearance: 'yes', turns: 'no', power: 'no', distance: 'no' },
  { clearance: 'yes', turns: 'yes', power: 'no', distance: 'no' },
  { clearance: 'yes', turns: 'yes', power: 'yes', distance: 'no' },
];

const zips = {};
for (const model of Object.keys(MODEL_INPUTS)) {
  const keep = new Set();
  for (const mode of MODES) {
    for (const extras of [[], ['1/2 bath']]) {
      for (const qty of [1, 2]) {
        let low = null;
        let high = null;
        for (let n = 0; n < 1000; n++) {
          const zip = String(n).padStart(3, '0') + '01';
          const r = verdictRange({ model, qty, zip, extras, base: null, ...mode });
          if (r.kind !== 'range') continue;
          if (low === null || r.low < low.value) low = { zip, value: r.low };
          if (high === null || r.high > high.value) high = { zip, value: r.high };
        }
        if (low === null || high === null) throw new Error(`No priced ZIP for ${model}`);
        keep.add(low.zip);
        keep.add(high.zip);
      }
    }
  }
  zips[model] = [...keep].sort();
}

const header = readFileSync(fileURLToPath(new URL('../vendor/permit-guide-pricing.js', import.meta.url)), 'utf8').split('\n')[0];
const commit = /commit ([0-9a-f]+)/.exec(header)?.[1];
if (!commit) throw new Error('Cannot read source commit from vendor file header');
const date = new Date().toISOString().slice(0, 10);

const lines = Object.entries(zips).map(([id, z]) => `  ${id}: [${z.map((x) => `'${x}'`).join(', ')}],`).join('\n');
const block = `export const NATIONWIDE_ZIPS: Record<ModelId, string[]> = {\n${lines}\n};\nexport const NATIONWIDE_ZIPS_SOURCE = { commit: '${commit}', date: '${date}' };`;

const src = readFileSync(target, 'utf8');
const re = /export const NATIONWIDE_ZIPS: [\s\S]*?export const NATIONWIDE_ZIPS_SOURCE = \{[^}]*\};/;
if (!re.test(src)) throw new Error('Generated block not found in verdict-range.ts');
writeFileSync(target, src.replace(re, block));
console.log(JSON.stringify(zips, null, 2));
