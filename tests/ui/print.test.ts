// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { buildReadable, renderPrintSummary, type PrintView } from '../../src/assessment/ui/print';
import { noteText } from '../../src/assessment/ui/copy';
import { questionCopy } from '../../src/assessment/ui/questions-copy';
import { recommend } from '../../src/assessment/core/rules';
import { leadTime, priceRecommendation } from '../../src/assessment/core/pricing';
import { lookupLocation } from '../../src/assessment/core/location';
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

  it('an unanswered budget (Continue with nothing picked) gives no budget line and no budget check', () => {
    const readable = buildReadable(view({ when: 'asap' }, '98101'));
    expect(readable.answers).not.toContain(questionCopy('budget', 'sixteen').title);
    expect(readable.answers).toContain(questionCopy('when', 'sixteen').title);
    expect(recommend(snapshot, { when: 'asap' }).toCheck).not.toContain('budget');
  });

  it('has no photo line: the photo section is gone (photos go through the Permit Guide)', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      const readable = buildReadable(view(answers, '98101'));
      expect(readable.answers, name).not.toMatch(/photo/i);
      expect(readable.toCheck, name).not.toMatch(/photo/i);
    }
  });
});
