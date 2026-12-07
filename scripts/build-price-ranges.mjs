// Regenerates the PRICE_RANGES literals in src/assessment/core/price-range.ts from the vendored Permit Guide engine.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const { createPricing } = require('../vendor/permit-guide-pricing.js');
const target = fileURLToPath(new URL('../src/assessment/core/price-range.ts', import.meta.url));

const bundled = await build({
  entryPoints: [target], bundle: true, write: false, format: 'cjs', platform: 'node', logLevel: 'silent',
});
const mod = { exports: {} };
new Function('module', 'exports', bundled.outputFiles[0].text)(mod, mod.exports);
const ranges = mod.exports.computePriceRanges(createPricing);

const header = readFileSync(fileURLToPath(new URL('../vendor/permit-guide-pricing.js', import.meta.url)), 'utf8').split('\n')[0];
const commit = /commit ([0-9a-f]+)/.exec(header)?.[1];
if (!commit) throw new Error('Cannot read source commit from vendor file header');
const date = new Date().toISOString().slice(0, 10);

const lines = Object.entries(ranges).map(([id, r]) => `  ${id}: { low: ${r.low}, high: ${r.high} },`).join('\n');
const block = `export const PRICE_RANGES: Record<ModelId, PriceRange> = {\n${lines}\n};\nexport const PRICE_RANGES_SOURCE = { commit: '${commit}', date: '${date}' };`;

const src = readFileSync(target, 'utf8');
const re = /export const PRICE_RANGES: [\s\S]*?export const PRICE_RANGES_SOURCE = \{[^}]*\};/;
if (!re.test(src)) throw new Error('Generated block not found in price-range.ts');
writeFileSync(target, src.replace(re, block));
console.log(JSON.stringify(ranges, null, 2));
