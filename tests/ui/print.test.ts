// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { buildReadable, renderPrintSummary, type PrintView } from '../../src/assessment/ui/print';
import { noteText } from '../../src/assessment/ui/copy';
import { recommend } from '../../src/assessment/core/rules';
import { leadTime, priceRecommendation } from '../../src/assessment/core/pricing';
import { lookupLocation } from '../../src/assessment/core/location';
import { visibleQuestions } from '../../src/assessment/core/questions';
import type { Answers, PlannerSnapshot } from '../../src/assessment/core/types';
import { FIXTURES } from './fixtures';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1, objects: [],
};

function view(answers: Answers, zip: string | null = null): PrintView {
  const location = zip === null ? null : lookupLocation(zip);
  const rec = recommend(snapshot, answers);
  return { rec, cost: priceRecommendation(rec, location, answers), lead: leadTime(rec, location), location, answers };
}

function render(v: PrintView): HTMLElement {
  const el = document.createElement('div');
  renderPrintSummary(el, v);
  return el;
}

const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');

describe('renderPrintSummary', () => {
  it('shows no price for any recommendation or location', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      for (const zip of [null, '98101', '99501', '59001']) {
        expect(text(render(view(answers, zip))), `${name} ${zip}`).not.toMatch(/\$\d/);
      }
    }
  });

  it('keeps the lead time and renders the timing note', () => {
    const v = view({ when: 'asap' }, '98101');
    const t = text(render(v));
    expect(t).toContain('Ready to ship about');
    expect(t).toContain(noteText('timing', v.lead));
    expect(text(render(view({ when: '1to3' })))).not.toContain(noteText('timing', v.lead));
  });
});

describe('buildReadable', () => {
  it('still returns the cost notes for the rep, with prices', () => {
    const readable = buildReadable(view({}, '99501'));
    expect(readable.costNotes).not.toBe('');
    expect(readable.costNotes).toMatch(/\$\d/);
  });

  it('keeps the rep list free of prices', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      expect(buildReadable(view(answers, '98101')).toCheck, name).not.toMatch(/\$\d/);
    }
  });

  it('adds only an answers line for the photo answer, which is not a question', () => {
    const base: Answers = { truckAccess: 'unsure' };
    const without = buildReadable(view(base));
    for (const photos of ['willSend', 'skip'] as const) {
      const withPhotos = buildReadable(view({ ...base, photos }));
      expect(withPhotos.toCheck).toEqual(without.toCheck);
      expect(withPhotos.answers.startsWith(without.answers)).toBe(true);
      expect(withPhotos.answers).toContain('Photos or video');
      expect(visibleQuestions({ ...base, photos })).toEqual(visibleQuestions(base));
      expect(recommend(snapshot, { ...base, photos }).toCheck).toEqual(recommend(snapshot, base).toCheck);
    }
  });
});
