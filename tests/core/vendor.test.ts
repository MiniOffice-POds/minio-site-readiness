import { describe, it, expect } from 'vitest';
import { createPricing } from '../../vendor/permit-guide-pricing.js';
import { resultFor } from '../../vendor/permit-guide-result.js';

describe('vendored Permit Guide engine', () => {
  it('resultFor gives U1 for a diy 160 sqft with clearance and no turns', () => {
    expect(
      resultFor({ branch: 'diy', sqft: 160, extras: [], clearance: 'yes', turns: 'no', power: 'no', distance: 'no' }),
    ).toBe('U1');
  });
  it('createPricing prices a permitted Sixteen pod at R1 in 98103 at 33900', () => {
    const answers = {
      model: 'Sixteen' as const, sqft: 160, width: 10, qty: 1, extras: [] as string[],
      zip: '98103', result: 'R1', branch: 'permitted' as const,
    };
    expect(createPricing(answers, { extras: [] }).quoteLines()[0].amount).toBe(33900);
  });
});
