import { describe, it, expect } from 'vitest';
import { createPricing } from '../../vendor/permit-guide-pricing.js';
import { resultFor } from '../../vendor/permit-guide-result.js';
import { MODEL_INPUTS } from '../../src/assessment/core/verdict-range';
import { TYPICAL } from '../../src/assessment/ui/copy';
import type { ModelId } from '../../src/assessment/core/types';

// TYPICAL in copy.ts: 1 pod, standard delivery (R1; the Station R0), gravel pad, no extras, the median over
// every ZIP3 the engine prices, rounded to the nearest $1k. The DIY price is U1 where the guide allows DIY.
function median(model: ModelId, branch: 'permitted' | 'diy', result: string): number {
  const { model: name, sqft, width } = MODEL_INPUTS[model];
  const totals: number[] = [];
  for (let n = 0; n < 1000; n++) {
    const zip = String(n).padStart(3, '0') + '01';
    const lines = createPricing({ model: name, sqft, width, qty: 1, extras: [], zip, result, branch }, { extras: [] }).quoteLines();
    if (lines.some((l) => typeof l.amount !== 'number')) continue;
    totals.push(lines.reduce((s, l) => s + (l.amount as number), 0));
  }
  if (totals.length === 0) throw new Error(`no priced ZIPs for ${model} ${branch} ${result}`);
  totals.sort((a, b) => a - b);
  return Math.round(totals[Math.floor(totals.length / 2)]! / 1000) * 1000;
}

const clear = { clearance: 'yes', turns: 'no', power: 'no', distance: 'no' } as const;

describe('TYPICAL', () => {
  it('matches the vendored Permit Guide engine', () => {
    for (const model of Object.keys(MODEL_INPUTS) as ModelId[]) {
      const { sqft } = MODEL_INPUTS[model];
      const permitted = resultFor({ branch: 'permitted', sqft, extras: [], ...clear })!;
      const diy = resultFor({ branch: 'diy', sqft, extras: [], ...clear });
      expect(TYPICAL[model], model).toEqual({
        permitted: median(model, 'permitted', permitted),
        diy: diy === null ? null : median(model, 'diy', diy),
      });
    }
  }, 60_000);
});
