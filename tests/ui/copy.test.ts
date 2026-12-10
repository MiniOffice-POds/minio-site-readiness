import { describe, it, expect } from 'vitest';
import {
  NO_ZIP_TEXT, PHOTO_ADVISOR_LINE, PHOTO_REQUEST, PHOTO_SEND_LABEL, PHOTO_SKIP_LABEL, PHOTO_TITLE, REP_LIST_TITLE, coverageText, headline, noteText, reasonText, toCheckText,
  AVERAGE, STARTS_AT, averageLine, startsAtLine,
} from '../../src/assessment/ui/copy';
import { createPricing } from '../../vendor/permit-guide-pricing.js';
import { MODEL_INPUTS } from '../../src/assessment/core/verdict-range';
import { MODELS } from '../../src/assessment/core/data';
import { recommend } from '../../src/assessment/core/rules';
import { QUESTION_ORDER } from '../../src/assessment/core/questions';
import type { ModelId, PlannerSnapshot, Recommendation } from '../../src/assessment/core/types';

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

describe('the timing note and the when and quote rep lines', () => {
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

describe('the opening price lines and the budget check', () => {
  it('one pod: what it starts at and what most projects average', () => {
    expect(startsAtLine('sixteen', 1)).toBe('The Sixteen starts at $33,900.');
    expect(averageLine('sixteen', 1)).toBe('Most Sixteen projects average around $49,000, delivered and set up.');
  });
  it('several pods: both figures times the pod count', () => {
    expect(startsAtLine('sixteen', 2)).toBe('2 Sixteens start at $67,800.');
    expect(averageLine('sixteen', 2)).toBe('For 2 pods, that is around $98,000, delivered and set up.');
    expect(startsAtLine('station', 3)).toBe('3 Stations start at $184,500.');
  });
  it('raises an error for a pod count that is not a whole number from 1', () => {
    for (const qty of [0, -1, 1.5, NaN]) {
      expect(() => startsAtLine('twelve', qty), String(qty)).toThrow();
      expect(() => averageLine('twelve', qty), String(qty)).toThrow();
    }
  });
  it('the averages are the ClickUp figures', () => {
    expect(AVERAGE).toEqual({ twelve: 36000, sixteen: 49000, station: 83000 });
  });
  it('STARTS_AT matches the pod line of the vendored Permit Guide engine', () => {
    for (const m of Object.keys(MODEL_INPUTS) as ModelId[]) {
      const { model, sqft, width } = MODEL_INPUTS[m];
      const lines = createPricing(
        { model, sqft, width, qty: 1, extras: [], zip: '98103', result: 'U1', branch: 'diy' }, { extras: [] },
      ).quoteLines();
      const pod = lines.find((l) => l.label === `The ${MODELS[m].name}`);
      expect(pod, m).toBeDefined();
      expect(STARTS_AT[m], m).toBe(pod!.amount);
    }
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
