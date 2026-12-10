// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { renderPlan, talkFirst, type PlanView } from '../../src/assessment/ui/plan-view';
import {
  PHOTO_ADVISOR_LINE, PHOTO_REQUEST, PHOTO_SEND_LABEL, PHOTO_SKIP_LABEL, coverageText, headline, leadTimeText, noteText, toCheckText,
} from '../../src/assessment/ui/copy';
import { KIT_EXPLAINER, planSteps } from '../../src/assessment/ui/plan-copy';
import { recommend } from '../../src/assessment/core/rules';
import { leadTime } from '../../src/assessment/core/pricing';
import { kitDrawing } from '../../src/assessment/ui/drawings';
import { lookupLocation } from '../../src/assessment/core/location';
import type { Answers, Location, ModelId, PlannerSnapshot } from '../../src/assessment/core/types';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1, objects: [],
};

const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');

function view(answers: Answers = {}, location: Location | null = null, offerPrint = false, model?: ModelId): PlanView {
  const rec = recommend(snapshot, answers, model);
  return {
    rec, lead: leadTime(rec, location), location, offerPrint,
    photos: answers.photos,
  };
}

function listen(el: HTMLElement, type: string): unknown[] {
  const events: unknown[] = [];
  el.addEventListener(type, (e) => events.push((e as CustomEvent).detail));
  return events;
}

function button(el: HTMLElement, label: string): HTMLButtonElement {
  const b = Array.from(el.querySelectorAll('button')).find((x) => x.textContent === label);
  if (!b) throw new Error(`no button "${label}"`);
  return b;
}

import { FIXTURES } from './fixtures';

/** The three call-to-action buttons and nothing else, in page order. */
const ctaLabels = (root: HTMLElement) => Array.from(root.querySelectorAll('.mo-plan__actions button')).map((b) => b.textContent);

let el: HTMLElement;
beforeEach(() => {
  document.body.replaceChildren();
  el = document.createElement('div');
  document.body.append(el);
});

describe('renderPlan', () => {
  it('shows headline, steps, rep list and talk-first buttons', () => {
    const r = recommend(snapshot, { truckAccess: 'unsure' });
    renderPlan(el, { rec: r, lead: leadTime(r, null), location: null, offerPrint: false });
    expect(el.querySelector('h2')!.textContent).toBe(headline(r));
    expect(el.querySelectorAll('ol > li').length).toBe(3);
    expect(el.querySelector('ol')!.getAttribute('role')).toBe('list');
    expect(text(el)).toContain("We'll check these with you on the call");
    expect(text(el)).toContain("Book a call and we'll go over these with you.");
    expect(Array.from(el.querySelectorAll('ul li')).map((li) => li.textContent)).toContain(toCheckText('truckAccess'));
    const buttons = Array.from(el.querySelectorAll('button')).map((b) => b.textContent);
    expect(buttons).toEqual(["I'll send some", 'Skip', "Let's talk", 'Get my quote', 'Save my plan', 'Back']);
    expect(button(el, "Let's talk").className).toContain('mo-btn--primary');
    expect(button(el, 'Get my quote').className).toContain('mo-btn--secondary');
  });

  it('empty rep list: no list, Design my pod first', () => {
    const r = recommend(snapshot, {});
    renderPlan(el, { rec: r, lead: leadTime(r, null), location: null, offerPrint: false });
    expect(text(el)).not.toContain("We'll check these with you on the call");
    expect(text(el)).not.toContain("Book a call and we'll go over these with you.");
    expect(ctaLabels(el).slice(0, 2)).toEqual(['Get my quote', "Let's talk"]);
    expect(button(el, 'Get my quote').className).toContain('mo-btn--primary');
  });

  it('each step shows its title, lines and link, opening in a new tab', () => {
    const outside = lookupLocation('75201')!;
    const v = view({}, outside);
    renderPlan(el, v);
    const steps = planSteps(v.rec, outside);
    const items = el.querySelectorAll('ol > li');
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
    renderPlan(el, view({ inside: ['half'] }));
    expect(el.querySelectorAll('ol > li')).toHaveLength(4);
    expect(text(el)).toContain('Your pod will need a licensed plumber to connect it to your water and sewer.');
  });

  it('shows the Twelve-with-shower note under the headline', () => {
    const v = view({ inside: ['shower'] }, null, false, 'twelve');
    renderPlan(el, v);
    expect(text(el)).toContain(noteText('twelveHalfBathOnly'));
    renderPlan(el, view({ inside: ['half'] }, null, false, 'twelve'));
    expect(text(el)).not.toContain(noteText('twelveHalfBathOnly'));
  });

  it('shows the lead time and coverage, and no price', () => {
    const seattle = lookupLocation('98101')!;
    const v = view({}, seattle);
    renderPlan(el, v);
    const t = text(el);
    expect(t).toContain(leadTimeText(v.lead));
    expect(t).toContain(coverageText(seattle));
    expect(t).not.toMatch(/\$\d/);
    expect(el.querySelector('details')).toBeNull();
    expect(t).not.toContain('See the breakdown');
  });

  it('shows no price for any recommendation', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      for (const zip of [null, '98101', '99501', '59001']) {
        renderPlan(el, view(answers, zip === null ? null : lookupLocation(zip)));
        expect(text(el), `${name} ${zip}`).not.toMatch(/\$\d/);
      }
    }
  });

  it('renders the timing note once when the client wants it as soon as possible', () => {
    const v = view({ when: 'asap' });
    renderPlan(el, v);
    expect(Array.from(el.querySelectorAll('.mo-plan__note')).map((n) => n.textContent)).toEqual([noteText('timing', v.lead)]);
    renderPlan(el, view({ when: '1to3' }));
    expect(el.querySelector('.mo-plan__note')).toBeNull();
  });

  it('talk mode shows no price and no breakdown', () => {
    renderPlan(el, view(FIXTURES.talk));
    expect(text(el)).not.toContain("We'll work this out with you");
    expect(el.querySelector('details')).toBeNull();
  });

  it('buttons emit minio:cta, minio:print and minio:back', () => {
    renderPlan(el, view({}, null, true));
    const cta = listen(el, 'minio:cta');
    const print = listen(el, 'minio:print');
    const back = listen(el, 'minio:back');
    button(el, 'Get my quote').click();
    button(el, "Let's talk").click();
    button(el, 'Save my plan').click();
    button(el, 'Print / save as PDF').click();
    button(el, 'Back').click();
    expect(cta).toEqual(['design', 'talk', 'save']);
    expect(print).toHaveLength(1);
    expect(back).toHaveLength(1);
    expect(Array.from(el.querySelectorAll('button')).map((b) => b.textContent))
      .toEqual([PHOTO_SEND_LABEL, PHOTO_SKIP_LABEL, 'Get my quote', "Let's talk", 'Save my plan', 'Print / save as PDF', 'Back']);
  });

  it('shows the photo request above the buttons, with the advisor line', () => {
    renderPlan(el, view());
    const section = el.querySelector('.mo-plan__photos')!;
    expect(section).not.toBeNull();
    expect(text(section)).toContain(PHOTO_REQUEST);
    expect(text(section)).toContain(PHOTO_ADVISOR_LINE);
    const actions = el.querySelector('.mo-plan__actions')!;
    expect(section.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el.querySelector('dialog, [role="dialog"]')).toBeNull();
  });

  it('the photo buttons report the choice without leaving the plan', () => {
    renderPlan(el, view());
    const seen = listen(el, 'minio:photos');
    const cta = listen(el, 'minio:cta');
    button(el, PHOTO_SEND_LABEL).click();
    button(el, PHOTO_SKIP_LABEL).click();
    expect(seen).toEqual(['willSend', 'skip']);
    expect(cta).toEqual([]);
    expect(el.querySelector('h2')).not.toBeNull();
  });

  it('marks the chosen photo button, and none before a choice', () => {
    const pressed = () => Array.from(el.querySelectorAll('.mo-plan__photos button'))
      .filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
    renderPlan(el, view());
    expect(pressed()).toEqual([]);
    renderPlan(el, view({ photos: 'willSend' }));
    expect(pressed()).toEqual([PHOTO_SEND_LABEL]);
    renderPlan(el, view({ photos: 'skip' }));
    expect(pressed()).toEqual([PHOTO_SKIP_LABEL]);
  });

  it('offers print only when asked', () => {
    renderPlan(el, view());
    expect(Array.from(el.querySelectorAll('button')).some((b) => b.textContent === 'Print / save as PDF')).toBe(false);
  });
});

describe('the kit explainer', () => {
  const withMethod = (method: 'kit' | 'tiltTrailer') => {
    const v = view();
    return { ...v, rec: { ...v.rec, method } };
  };

  it('shows under Delivery for a kit: its picture, title and items', () => {
    renderPlan(el, withMethod('kit'));
    const ex = el.querySelector('.mo-plan__explainer')!;
    expect(ex.closest('li')!.querySelector('h3')!.textContent).toBe('Delivery');
    expect(ex.querySelector('svg')!.outerHTML).toBe(new DOMParser().parseFromString(kitDrawing(), 'text/html').body.innerHTML);
    expect(text(ex)).toContain(KIT_EXPLAINER.title);
    expect(Array.from(ex.querySelectorAll('li')).map((li) => li.textContent)).toEqual(KIT_EXPLAINER.items);
  });

  it('is not shown for any other delivery method', () => {
    renderPlan(el, withMethod('tiltTrailer'));
    expect(el.querySelector('.mo-plan__explainer')).toBeNull();
  });
});

describe('talkFirst', () => {
    it("a talk recommendation leads with Let's talk even when the rep list is empty", () => {
    const rec = { ...recommend(snapshot, {}), method: 'talk' as const, toCheck: [] };
    expect(talkFirst(rec)).toBe(true);
    renderPlan(el, { rec, lead: leadTime(rec, null), location: null, offerPrint: false });
    expect(el.querySelector('.mo-plan__replist')).toBeNull();
    expect(ctaLabels(el).slice(0, 2)).toEqual(["Let's talk", 'Get my quote']);
  });

  it('is true only when the rep list has items', () => {
    expect(talkFirst(recommend(snapshot, {}))).toBe(false);
    expect(talkFirst(recommend(snapshot, { truckAccess: 'unsure' }))).toBe(true);
  });
});
