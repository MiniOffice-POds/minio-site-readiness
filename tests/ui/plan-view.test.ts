// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { leadBlock, planNotes, stepList, talkFirst } from '../../src/assessment/ui/plan-view';
import { coverageText, leadTimeText, noteText } from '../../src/assessment/ui/copy';
import { KIT_EXPLAINER, planSteps } from '../../src/assessment/ui/plan-copy';
import { recommend } from '../../src/assessment/core/rules';
import { leadTime } from '../../src/assessment/core/pricing';
import { kitDrawing } from '../../src/assessment/ui/drawings';
import { lookupLocation } from '../../src/assessment/core/location';
import type { Answers, Location, ModelId, PlannerSnapshot, Recommendation } from '../../src/assessment/core/types';
import { FIXTURES } from './fixtures';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1, objects: [],
};

const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');

/** The plan pieces as the verdict screen puts them together: notes, steps, lead block. */
function render(rec: Recommendation, location: Location | null = null): HTMLElement {
  const el = document.createElement('div');
  el.append(...planNotes(rec, leadTime(rec, location)), stepList(rec, location), leadBlock(rec, leadTime(rec, location), location));
  document.body.replaceChildren(el);
  return el;
}

const rec = (answers: Answers = {}, model?: ModelId) => recommend(snapshot, answers, model);

beforeEach(() => { document.body.replaceChildren(); });

describe('stepList', () => {
  it('is a list of steps with the list role', () => {
    const el = render(rec({ truckAccess: 'unsure' }));
    expect(el.querySelectorAll('ol.mo-plan__steps > li').length).toBe(3);
    expect(el.querySelector('ol')!.getAttribute('role')).toBe('list');
  });

  it('each step shows its title, lines and link, opening in a new tab', () => {
    const outside = lookupLocation('75201')!;
    const r = rec();
    const el = render(r, outside);
    const steps = planSteps(r, outside);
    const items = el.querySelectorAll('ol.mo-plan__steps > li');
    expect(items).toHaveLength(steps.length);
    steps.forEach((step, i) => {
      const li = items[i]!;
      expect(li.querySelector('h3')!.textContent).toBe(step.title);
      for (const line of step.lines) expect(text(li)).toContain(line);
      const a = li.querySelector('a');
      if (step.link === null) {
        expect(a).toBeNull();
      } else {
        expect(a!.getAttribute('href')).toBe(step.link.href);
        expect(a!.textContent).toBe(step.link.label);
        expect(a!.target).toBe('_blank');
        expect(a!.rel).toBe('noopener');
      }
    });
    expect(el.querySelector('a[href="contractor/power.html?model=sixteen&door=standard&amps=30"]')).not.toBeNull();
  });

  it('adds the Water step with a bathroom', () => {
    const el = render(rec({ inside: ['half'] }));
    expect(el.querySelectorAll('ol.mo-plan__steps > li')).toHaveLength(4);
    expect(text(el)).toContain('Your pod will need a licensed plumber to connect it to your water and sewer.');
  });
});

describe('planNotes', () => {
  it('shows the Twelve-with-shower note', () => {
    expect(text(render(rec({ inside: ['shower'] }, 'twelve')))).toContain(noteText('twelveHalfBathOnly'));
    expect(text(render(rec({ inside: ['half'] }, 'twelve')))).not.toContain(noteText('twelveHalfBathOnly'));
  });

  it('renders the timing note once when the client wants it as soon as possible', () => {
    const r = rec({ when: 'asap' });
    const el = render(r);
    expect(Array.from(el.querySelectorAll('.mo-plan__note')).map((n) => n.textContent)).toEqual([noteText('timing', leadTime(r, null))]);
    expect(render(rec({ when: '1to3' })).querySelector('.mo-plan__note')).toBeNull();
  });
});

describe('leadBlock', () => {
  it('shows the lead time and coverage, and no price', () => {
    const seattle = lookupLocation('98101')!;
    const r = rec();
    const t = text(render(r, seattle));
    expect(t).toContain(leadTimeText(leadTime(r, seattle)));
    expect(t).toContain(coverageText(seattle));
    expect(t).not.toMatch(/\$\d/);
  });

  it('leaves the lead time out for talk', () => {
    const r = rec(FIXTURES.talk);
    expect(text(render(r))).not.toContain(leadTimeText(leadTime(r, null)));
  });
});

describe('the plan pieces show no price', () => {
  it('for any recommendation', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      for (const zip of [null, '98101', '99501', '59001']) {
        const el = render(rec(answers), zip === null ? null : lookupLocation(zip));
        expect(text(el), `${name} ${zip}`).not.toMatch(/\$\d/);
      }
    }
  });
});

describe('the kit explainer', () => {
  it('shows under Delivery for a kit: its picture, title and items', () => {
    const el = render({ ...rec(), method: 'kit' });
    const ex = el.querySelector('.mo-plan__explainer')!;
    expect(ex.closest('li')!.querySelector('h3')!.textContent).toBe('Delivery');
    expect(ex.querySelector('svg')!.outerHTML).toBe(new DOMParser().parseFromString(kitDrawing(), 'text/html').body.innerHTML);
    expect(text(ex)).toContain(KIT_EXPLAINER.title);
    expect(Array.from(ex.querySelectorAll('li')).map((li) => li.textContent)).toEqual(KIT_EXPLAINER.items);
  });

  it('is not shown for any other delivery method', () => {
    expect(render({ ...rec(), method: 'tiltTrailer' }).querySelector('.mo-plan__explainer')).toBeNull();
  });
});

describe('talkFirst', () => {
  it("a talk recommendation leads with Let's talk even when the rep list is empty", () => {
    expect(talkFirst({ ...rec(), method: 'talk', toCheck: [] })).toBe(true);
  });

  it('is true only when the rep list has items', () => {
    expect(talkFirst(rec())).toBe(false);
    expect(talkFirst(rec({ truckAccess: 'unsure' }))).toBe(true);
  });
});
