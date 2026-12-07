import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { PRICE_RANGES, computePriceRanges } from '../../src/assessment/core/price-range';

const require = createRequire(import.meta.url);
const { createPricing } = require('../../vendor/permit-guide-pricing.js');

describe('price ranges', () => {
  it('match what the Permit Guide engine computes', () => {
    expect(computePriceRanges(createPricing)).toEqual(PRICE_RANGES);
  });
  it('are multiples of 1000 with low < high', () => {
    for (const r of Object.values(PRICE_RANGES)) {
      expect(r.low % 1000).toBe(0);
      expect(r.high % 1000).toBe(0);
      expect(r.low).toBeLessThan(r.high);
    }
  });
  it('Sixteen sits inside the spec sanity band', () => {
    expect(PRICE_RANGES.sixteen.low).toBeGreaterThanOrEqual(35000);
    expect(PRICE_RANGES.sixteen.low).toBeLessThanOrEqual(45000);
    expect(PRICE_RANGES.sixteen.high).toBeGreaterThanOrEqual(45000);
    expect(PRICE_RANGES.sixteen.high).toBeLessThanOrEqual(60000);
  });
});
