import { describe, it, expect } from 'vitest';
import { verdictRange } from '../../src/assessment/core/verdict-range';
import { handoffAnswers } from '../../src/assessment/core/handoff';
import type { HandoffAnswers } from '../../src/assessment/core/handoff';
import type { ModelId } from '../../src/assessment/core/types';

const A: HandoffAnswers = {
  model: 'sixteen', qty: 1, zip: '98103', extras: [],
  clearance: 'yes', turns: 'no', power: null, distance: null, base: null,
};

const one = (n: number) => ({ low: n - (n % 1000 === 0 ? 0 : n % 1000), high: Math.ceil(n / 1000) * 1000 });

describe('verdictRange', () => {
  it('prices a DIY-qualifying Sixteen both ways: DIY U1 and permitted R1', () => {
    // DIY: 33,900 pod + 1,500 shipping + 2,000 install + 4,945 gravel + 1,500 electrical = 43,845.
    // Permitted: the same plus the 1,500 electrical permit package and 5,000 interior finish = 50,345.
    expect(verdictRange(A)).toEqual({
      kind: 'prices', zipKnown: true,
      permitted: { ...one(50345), about: 50000 },
      diy: { ...one(43845), about: 44000 },
    });
  });

  it('shows only the permitted price when a half bath rules out DIY; the bath builds on site (kit, R0)', () => {
    expect(verdictRange({ ...A, extras: ['1/2 bath'] }))
      .toEqual({ kind: 'prices', zipKnown: true, permitted: { low: 84000, high: 85000, about: 84000 }, diy: null });
  });

  it('shows only the permitted price when only on-site assembly fits', () => {
    expect(verdictRange({ ...A, turns: 'yes', power: 'yes', distance: 'no' }))
      .toMatchObject({ kind: 'prices', permitted: { low: 69000, high: 70000 }, diy: null });
  });

  it('prices a Twelve with a shower the same as a Twelve with no bath, as the Permit Guide does', () => {
    const withShower = handoffAnswers('twelve', 1, { zip: '98103', inside: ['shower'] }, 'gravel');
    const noBath = handoffAnswers('twelve', 1, { zip: '98103', inside: ['none'] }, 'gravel');
    expect(verdictRange(withShower)).toEqual(verdictRange(noBath));
  });

  it('uses the qty 1 permit amount once for the low and per pod for the high when qty is above 1', () => {
    expect(verdictRange({ ...A, qty: 2 })).toMatchObject({ permitted: { low: 95000, high: 97000, about: null } });
  });

  it('drops the gravel pad on level ground and on an existing base without a building permit', () => {
    const expected = { kind: 'prices', zipKnown: true, permitted: { low: 45000, high: 46000, about: 45000 }, diy: { low: 38000, high: 39000, about: 39000 } };
    expect(verdictRange({ ...A, base: 'ground' })).toEqual(expected);
    expect(verdictRange({ ...A, base: 'existing' })).toEqual(expected);
  });

  it('keeps the slab on an existing base when a building permit applies', () => {
    expect(verdictRange({ ...A, extras: ['1/2 bath'], base: 'existing' }))
      .toMatchObject({ permitted: { low: 84000, high: 85000 }, diy: null });
  });

  it('takes both answers for an unknown yes/no field, and shows low to high then', () => {
    expect(verdictRange({ ...A, turns: null })).toEqual({
      kind: 'prices', zipKnown: true,
      permitted: { low: 50000, high: 70000, about: null },
      diy: { low: 43000, high: 50000, about: null },
    });
  });

  it('a truck that can drive up keeps the kit price out of both prices', () => {
    const h = handoffAnswers('sixteen', 1, { zip: '98103', inside: ['none'], truckAccess: 'yes' }, 'existing');
    expect(h.turns).toBe('no');
    expect(verdictRange(h)).toMatchObject({ permitted: { about: 45000 }, diy: { about: 39000 } });
  });

  it('is unpriced when the engine cannot price shipping to the ZIP', () => {
    expect(verdictRange({ ...A, zip: '00000' })).toEqual({ kind: 'unpriced' });
    expect(verdictRange({ ...A, zip: 'V6B 1A1' })).toEqual({ kind: 'unpriced' });
  });

  it('gives the nationwide spread when the ZIP is unknown', () => {
    const r = verdictRange({ ...A, zip: null });
    if (r.kind !== 'prices' || r.diy === null) throw new Error('expected two prices');
    expect(r.zipKnown).toBe(false);
    expect(r.permitted.low).toBeLessThanOrEqual(50000);
    expect(r.permitted.high).toBeGreaterThanOrEqual(51000);
    expect(r.diy.low).toBeLessThanOrEqual(43000);
  });

  it('matches the min and max over every ZIP3 when the ZIP is unknown', () => {
    type S = { low: number; high: number } | null;
    const widen = (a: S, b: S): S => (b === null ? a : a === null ? { low: b.low, high: b.high } : { low: Math.min(a.low, b.low), high: Math.max(a.high, b.high) });
    const bare = (s: { low: number; high: number } | null): S => (s === null ? null : { low: s.low, high: s.high });
    const sweep = (h: HandoffAnswers) => {
      let permitted: S = null;
      let diy: S = null;
      for (let n = 0; n < 1000; n++) {
        const r = verdictRange({ ...h, zip: String(n).padStart(3, '0') + '01' });
        if (r.kind !== 'prices') continue;
        permitted = widen(permitted, r.permitted);
        diy = widen(diy, r.diy);
      }
      return { permitted, diy };
    };
    const ends = (h: HandoffAnswers) => {
      const r = verdictRange(h);
      if (r.kind !== 'prices') throw new Error('expected prices');
      return { permitted: bare(r.permitted), diy: bare(r.diy) };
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
    for (const [name, h] of cases) expect(ends(h), name).toEqual(sweep(h));
  }, 60_000);

  it('is fast for the Station with every yes/no field and the ZIP unknown', () => {
    const h: HandoffAnswers = {
      model: 'station', qty: 1, zip: null, extras: [],
      clearance: null, turns: null, power: null, distance: null, base: null,
    };
    const start = performance.now();
    const r = verdictRange(h);
    const ms = performance.now() - start;
    expect(r.kind).toBe('prices');
    expect(ms).toBeLessThan(200);
  });
});
