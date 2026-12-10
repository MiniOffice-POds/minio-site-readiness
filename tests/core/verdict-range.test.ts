import { describe, it, expect } from 'vitest';
import { verdictRange } from '../../src/assessment/core/verdict-range';
import type { HandoffAnswers } from '../../src/assessment/core/handoff';
import type { ModelId } from '../../src/assessment/core/types';

const A: HandoffAnswers = {
  model: 'sixteen', qty: 1, zip: '98103', extras: [],
  clearance: 'yes', turns: 'no', power: null, distance: null, base: null,
};

describe('verdictRange', () => {
  it('prices a DIY-qualifying Sixteen from DIY U1 to permitted R1', () => {
    expect(verdictRange(A)).toEqual({ kind: 'range', low: 44000, high: 52000, zipKnown: true });
  });

  it('prices both ends from the permitted branch when a half bath rules out DIY', () => {
    expect(verdictRange({ ...A, extras: ['1/2 bath'] })).toEqual({ kind: 'range', low: 84000, high: 84000, zipKnown: true });
  });

  it('uses the qty 1 permit amount once for the low and per pod for the high when qty is above 1', () => {
    expect(verdictRange({ ...A, qty: 2 })).toEqual({ kind: 'range', low: 84000, high: 100000, zipKnown: true });
  });

  it('drops the gravel pad on level ground', () => {
    expect(verdictRange({ ...A, base: 'ground' })).toEqual({ kind: 'range', low: 39000, high: 47000, zipKnown: true });
  });

  it('keeps the slab on an existing base when a building permit applies', () => {
    expect(verdictRange({ ...A, extras: ['1/2 bath'], base: 'existing' }))
      .toEqual({ kind: 'range', low: 84000, high: 84000, zipKnown: true });
  });

  it('takes both answers for an unknown yes/no field', () => {
    expect(verdictRange({ ...A, turns: null })).toEqual({ kind: 'range', low: 44000, high: 69000, zipKnown: true });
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
    const models: ModelId[] = ['twelve', 'sixteen', 'station'];
    for (const model of models) {
      for (const extras of [[], ['1/2 bath']]) {
        for (const qty of [1, 2]) {
          const h: HandoffAnswers = { ...A, model, extras, qty, zip: null };
          let low = Infinity;
          let high = -Infinity;
          for (let n = 0; n < 1000; n++) {
            const r = verdictRange({ ...h, zip: String(n).padStart(3, '0') + '01' });
            if (r.kind !== 'range') continue;
            low = Math.min(low, r.low);
            high = Math.max(high, r.high);
          }
          expect(verdictRange(h), `${model} ${extras.join(',') || 'no extras'} qty ${qty}`)
            .toEqual({ kind: 'range', low, high, zipKnown: false });
        }
      }
    }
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
