import { describe, it, expect } from 'vitest';
import { verdictRange } from '../../src/assessment/core/verdict-range';
import type { VerdictRange } from '../../src/assessment/core/verdict-range';
import { handoffAnswers } from '../../src/assessment/core/handoff';
import type { HandoffAnswers } from '../../src/assessment/core/handoff';
import type { ModelId } from '../../src/assessment/core/types';

const A: HandoffAnswers = {
  model: 'sixteen', qty: 1, zip: '98103', extras: [],
  clearance: 'yes', turns: 'no', power: null, distance: null, base: null,
};

describe('verdictRange', () => {
  it('prices a DIY-qualifying Sixteen from DIY U1 to permitted R1', () => {
    expect(verdictRange(A)).toEqual({ kind: 'range', low: 43000, high: 52000, zipKnown: true });
  });

  it('prices both ends from the permitted branch when a half bath rules out DIY', () => {
    expect(verdictRange({ ...A, extras: ['1/2 bath'] })).toEqual({ kind: 'range', low: 83000, high: 84000, zipKnown: true });
  });

  it('prices a Twelve with a shower the same as a Twelve with no bath, as the Permit Guide does', () => {
    const withShower = handoffAnswers('twelve', 1, { zip: '98103', inside: ['shower'] }, 'gravel');
    const noBath = handoffAnswers('twelve', 1, { zip: '98103', inside: ['none'] }, 'gravel');
    expect(verdictRange(withShower)).toEqual(verdictRange(noBath));
  });

  it('uses the qty 1 permit amount once for the low and per pod for the high when qty is above 1', () => {
    expect(verdictRange({ ...A, qty: 2 })).toEqual({ kind: 'range', low: 83000, high: 100000, zipKnown: true });
  });

  it('drops the gravel pad on level ground', () => {
    expect(verdictRange({ ...A, base: 'ground' })).toEqual({ kind: 'range', low: 38000, high: 47000, zipKnown: true });
  });

  it('keeps the slab on an existing base when a building permit applies', () => {
    expect(verdictRange({ ...A, extras: ['1/2 bath'], base: 'existing' }))
      .toEqual({ kind: 'range', low: 83000, high: 84000, zipKnown: true });
  });

  it('takes both answers for an unknown yes/no field', () => {
    expect(verdictRange({ ...A, turns: null })).toEqual({ kind: 'range', low: 43000, high: 70000, zipKnown: true });
  });

  it('rounds the low down and the high up to the $1,000, so the quote is never outside the range', () => {
    // Unrounded, this Sixteen is $43,845 to $51,845 (and $83,723 with a half bath).
    expect(verdictRange(A)).toMatchObject({ low: 43000, high: 52000 });
    expect(verdictRange({ ...A, extras: ['1/2 bath'] })).toMatchObject({ low: 83000, high: 84000 });
  });

  it('is unpriced when the engine cannot price shipping to the ZIP', () => {
    expect(verdictRange({ ...A, zip: '00000' })).toEqual({ kind: 'unpriced' });
    expect(verdictRange({ ...A, zip: 'V6B 1A1' })).toEqual({ kind: 'unpriced' });
  });

  it('gives the nationwide spread when the ZIP is unknown', () => {
    const r = verdictRange({ ...A, zip: null });
    if (r.kind !== 'range') throw new Error('expected a range');
    expect(r.zipKnown).toBe(false);
    expect(r.low).toBeLessThanOrEqual(44000);
    expect(r.high).toBeGreaterThanOrEqual(52000);
  });

  it('matches the min and max over every ZIP3 when the ZIP is unknown', () => {
    const sweep = (h: HandoffAnswers): VerdictRange => {
      let low = Infinity;
      let high = -Infinity;
      for (let n = 0; n < 1000; n++) {
        const r = verdictRange({ ...h, zip: String(n).padStart(3, '0') + '01' });
        if (r.kind !== 'range') continue;
        low = Math.min(low, r.low);
        high = Math.max(high, r.high);
      }
      return { kind: 'range', low, high, zipKnown: false };
    };
    const crane = { clearance: 'yes', turns: 'yes', power: 'no', distance: 'no' } as const;
    const kit = { clearance: 'yes', turns: 'yes', power: 'yes', distance: 'no' } as const;
    const cases: [string, HandoffAnswers][] = [];
    for (const model of ['twelve', 'sixteen', 'station'] as ModelId[]) {
      for (const qty of [1, 2, 3]) {
        const h: HandoffAnswers = { ...A, model, qty, zip: null };
        cases.push(
          [`${model} qty ${qty} DIY-qualifying`, h],
          [`${model} qty ${qty} half bath`, { ...h, extras: ['1/2 bath'] }],
          [`${model} qty ${qty} crane`, { ...h, ...crane }],
          [`${model} qty ${qty} kit`, { ...h, ...kit }],
        );
      }
      cases.push(
        [`${model} ground`, { ...A, model, zip: null, base: 'ground' }],
        [`${model} crane ground`, { ...A, model, zip: null, base: 'ground', ...crane }],
        [`${model} Kitchenette`, { ...A, model, zip: null, extras: ['Kitchenette'] }],
        [`${model} crane Kitchenette qty 2`, { ...A, model, qty: 2, zip: null, extras: ['Kitchenette'], ...crane }],
      );
    }
    // The case that a ZIP list picked from rounded totals got wrong (low 145000 instead of 144000).
    cases.push(['sixteen qty 3 crane, review case', {
      model: 'sixteen', qty: 3, zip: null, extras: [], base: null, ...crane,
    }]);
    for (const [name, h] of cases) expect(verdictRange(h), name).toEqual(sweep(h));
  }, 60_000);

  it('is fast for the Station with every yes/no field and the ZIP unknown', () => {
    const h: HandoffAnswers = {
      model: 'station', qty: 1, zip: null, extras: [],
      clearance: null, turns: null, power: null, distance: null, base: null,
    };
    const start = performance.now();
    const r = verdictRange(h);
    const ms = performance.now() - start;
    expect(r.kind).toBe('range');
    expect(ms).toBeLessThan(200);
  });
});
