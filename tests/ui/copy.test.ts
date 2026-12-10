import { describe, it, expect } from 'vitest';
import {
  NO_ZIP_TEXT, PHOTO_ADVISOR_LINE, PHOTO_REQUEST, PHOTO_SEND_LABEL, PHOTO_SKIP_LABEL, PHOTO_TITLE, REP_LIST_TITLE, coverageText, headline, noteText, rangeLine, reasonText, toCheckText,
} from '../../src/assessment/ui/copy';
import { PRICE_RANGES } from '../../src/assessment/core/price-range';
import { recommend } from '../../src/assessment/core/rules';
import { QUESTION_ORDER } from '../../src/assessment/core/questions';
import type { PlannerSnapshot, Recommendation } from '../../src/assessment/core/types';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1, objects: [],
};
const rec = (o: Partial<Recommendation>): Recommendation => ({ ...recommend(snapshot, {}), ...o });

describe('headline', () => {
  it('examples from the spec', () => {
    expect(headline(rec({ method: 'shedMule' }))).toBe("You can have a Sixteen delivered by truck and shed mule. You'll need a gravel pad and an outdoor outlet.");
    expect(headline(rec({ model: 'twelve', base: 'existing' }))).toBe("You can have a Twelve delivered on a tilt trailer onto your existing base. You'll need an outdoor outlet.");
    expect(headline(rec({ method: 'crane', bathroom: 'shower' }))).toBe("You can have a Sixteen lifted in by crane. You'll need a gravel pad, an outdoor outlet and a plumber for the bathroom.");
    expect(headline(rec({ method: 'talk' }))).toBe("Your yard needs a closer look. Let's work out the best way in together.");
  });
  it('kit and raised base', () => {
    expect(headline(rec({ method: 'kit', base: 'raised' }))).toBe("You can have a Sixteen brought in as a kit and built on the spot. You'll need a raised base and an outdoor outlet.");
  });
});

describe('rep list copy', () => {
  it('has the verbatim title', () => {
    expect(REP_LIST_TITLE).toBe("We'll check these with you on the call");
  });
  it('every rep-list code has text', () => {
    for (const id of QUESTION_ORDER) expect(toCheckText(id).length).toBeGreaterThan(0);
    for (const code of ['baseSlab', 'baseGravel', 'baseDeck'] as const) expect(toCheckText(code).length).toBeGreaterThan(0);
  });
  it('is a topic phrase, not an instruction', () => {
    expect(toCheckText('truckAccess')).toBe('Whether a truck can drive up to the spot');
    expect(toCheckText('baseSlab')).toBe('Whether your slab or patio is big enough and level');
  });
});

describe('reasons and notes', () => {
  it('has plain words for the new turn reason', () => {
    expect(reasonText('pathTurn')).toMatch(/corner/);
    expect(reasonText('pathSteep').length).toBeGreaterThan(0);
  });
  it('has text for every remaining note', () => {
    for (const code of ['softGround', 'twelveHalfBathOnly', 'kitUnloading', 'clearance'] as const) {
      expect(noteText(code).length).toBeGreaterThan(0);
    }
  });
});

describe('the timing note and About you rep lines', () => {
  it('writes the timing note with the lead time range, or one number', () => {
    expect(noteText('timing', { minWeeks: 4, maxWeeks: 9 })).toBe(
      "Our build time is about 4 to 9 weeks after we receive payment. We'll talk through timing on the call.");
    expect(noteText('timing', { minWeeks: 6, maxWeeks: 6 })).toBe(
      "Our build time is about 6 weeks after we receive payment. We'll talk through timing on the call.");
  });
  it('a recommendation with the pod right on the ground does not mention a gravel pad', () => {
    expect(headline(rec({ base: 'ground' }))).not.toMatch(/gravel/i);
  });
  it('raises an error when the timing note has no lead time', () => {
    expect(() => noteText('timing')).toThrow();
  });
  it('has the rep lines', () => {
    expect(toCheckText('timing')).toBe('Timing: client wants it as soon as possible');
    expect(toCheckText('otherQuote')).toBe('Has another quote');
  });
});

describe('rangeLine and the budget check', () => {
  it('writes the range with dollar signs and thousands separators', () => {
    const { low, high } = PRICE_RANGES.sixteen;
    const fmt = (n: number) => '$' + n.toLocaleString('en-US');
    expect(rangeLine('sixteen')).toBe(`Most Sixteen projects land between ${fmt(low)} and ${fmt(high)}, delivered and hooked up.`);
    expect(rangeLine('twelve')).toContain('$37,000 and $51,000');
  });
  it('the rep line for budget', () => {
    expect(toCheckText('budget')).toBe('Talk through budget and options, e.g. a smaller pod');
  });
});

describe('client copy without a price', () => {
  it('the photo section and coverage lines carry no price and no em dash', () => {
    const all = [
      PHOTO_TITLE, PHOTO_REQUEST, PHOTO_SEND_LABEL, PHOTO_SKIP_LABEL, PHOTO_ADVISOR_LINE, NO_ZIP_TEXT,
      coverageText(null), coverageText({ inCoverage: false } as Parameters<typeof coverageText>[0]),
    ].join(' ');
    expect(all).not.toMatch(/\$\d/);
    expect(all).not.toContain('—');
    expect(all.toLowerCase()).not.toContain('price');
  });
});
