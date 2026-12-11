// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  PRICES_NOTE, PRICES_NO_ZIP, pricesBlock, priceFigure, renderVerdict, type VerdictView,
} from '../../src/assessment/ui/verdict-view';
import {
  TALK_FIRST_LINE, coverageText, leadTimeText, toCheckText, verdictChecks, verdictHeadline,
} from '../../src/assessment/ui/copy';
import { recommend } from '../../src/assessment/core/rules';
import { leadTime } from '../../src/assessment/core/pricing';
import { lookupLocation } from '../../src/assessment/core/location';
import type { VerdictRange } from '../../src/assessment/core/verdict-range';
import type { Answers, PlannerSnapshot, Recommendation } from '../../src/assessment/core/types';
import { FIXTURES } from './fixtures';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1, objects: [],
};
const RANGE: VerdictRange = {
  kind: 'prices', zipKnown: true,
  permitted: { low: 52000, high: 53000, about: 53000 },
  diy: { low: 38000, high: 45000, about: null },
};
const RANGE_PARTS = ['Your project would likely run', 'We handle permits', 'about $53,000', 'You handle permits', '$38,000 to $45,000', PRICES_NOTE];
/** The text of each leaf element, in order. */
const parts = (el: Element): string[] => Array.from(el.querySelectorAll('*')).filter((n) => n.children.length === 0).map((n) => n.textContent ?? '');

const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');

function view(answers: Answers = {}, over: Partial<VerdictView> = {}): VerdictView {
  const rec = recommend(snapshot, answers);
  return {
    rec, lead: leadTime(rec, null), location: null, snapshot,
    range: rec.method === 'talk' ? null : RANGE, saved: false, ...over,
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

const withCheck = (rec: Recommendation, toCheck: Recommendation['toCheck']): Recommendation => ({ ...rec, toCheck });

let el: HTMLElement;
beforeEach(() => {
  document.body.replaceChildren();
  el = document.createElement('div');
  document.body.append(el);
});

describe('verdictHeadline', () => {
  const rec = recommend(snapshot, {});
  it('no open items', () => {
    expect(verdictHeadline(withCheck(rec, []))).toBe('Good news: The Sixteen works in your yard.');
  });
  it('open items, plural and singular', () => {
    expect(verdictHeadline(withCheck(rec, ['zip', 'truckAccess'])))
      .toBe('Good news: The Sixteen can work in your yard, with 2 things to confirm.');
    expect(verdictHeadline(withCheck(rec, ['zip'])))
      .toBe('Good news: The Sixteen can work in your yard, with 1 thing to confirm.');
  });
  it('talk', () => {
    expect(verdictHeadline({ ...rec, method: 'talk' })).toBe("Your yard needs a closer look. Let's talk it through.");
  });
});

describe('verdictChecks', () => {
  const rec = recommend(snapshot, {});
  it('fit, delivery, base and power', () => {
    expect(verdictChecks({ ...rec, method: 'shedMule', base: 'gravel', amps: 30 }))
      .toEqual(['Fits the space you drew', 'Delivered by truck and shed mule', 'Sits on a gravel pad', '30A power']);
  });
  it('each base and 50A', () => {
    expect(verdictChecks({ ...rec, base: 'existing' })[2]).toBe('Your existing base works');
    expect(verdictChecks({ ...rec, base: 'ground' })[2]).toBe('Level ground, no pad needed');
    expect(verdictChecks({ ...rec, base: 'raised' })[2]).toBe('Needs a raised base');
    expect(verdictChecks({ ...rec, amps: 50 })[3]).toBe('50A power');
  });
  it('each delivery method', () => {
    expect(verdictChecks({ ...rec, method: 'tiltTrailer' })[1]).toBe('Delivered on a tilt trailer');
    expect(verdictChecks({ ...rec, method: 'crane' })[1]).toBe('Lifted in by crane');
    expect(verdictChecks({ ...rec, method: 'kit' })[1]).toBe('Brought in as a kit and built on the spot');
  });
  it('talk leaves the delivery check out, so there are 3', () => {
    const checks = verdictChecks({ ...rec, method: 'talk', base: 'gravel', amps: 50 });
    expect(checks).toEqual(['Fits the space you drew', 'Sits on a gravel pad', '50A power']);
  });
  it('has 3 or 4 items for every fixture, with no em dash and no price', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      const checks = verdictChecks(recommend(snapshot, answers));
      expect(checks.length, name).toBeGreaterThanOrEqual(3);
      expect(checks.length, name).toBeLessThanOrEqual(4);
      expect(checks.join(' '), name).not.toMatch(/—|\$\d/);
    }
  });
});

describe('prices', () => {
  it('one figure when the span is one, else low to high', () => {
    expect(priceFigure({ low: 52000, high: 53000, about: 53000 })).toBe('about $53,000');
    expect(priceFigure({ low: 38000, high: 45000, about: null })).toBe('$38,000 to $45,000');
  });

  it('two boxes, permits first, with the note', () => {
    const block = pricesBlock(RANGE);
    expect(Array.from(block.querySelectorAll('.mo-verdict__price-label')).map((n) => n.textContent))
      .toEqual(['We handle permits', 'You handle permits']);
    expect(parts(block)).toEqual(RANGE_PARTS);
  });

  it('one box when the client cannot handle permits', () => {
    const block = pricesBlock({ ...RANGE, diy: null });
    expect(block.querySelectorAll('.mo-verdict__price').length).toBe(1);
    expect(text(block)).not.toContain('You handle permits');
  });

  it('the ZIP hint and the unpriced line', () => {
    expect(parts(pricesBlock({ ...RANGE, zipKnown: false }))).toEqual([...RANGE_PARTS.slice(0, -1), `${PRICES_NOTE} ${PRICES_NO_ZIP}`]);
    expect(text(pricesBlock({ kind: 'unpriced' }))).toBe("We'll confirm your price on a quick call.");
  });

  it('the note has no em dash', () => {
    expect(PRICES_NOTE).not.toContain('\u2014');
  });
});

describe('renderVerdict', () => {
  it('shows the headline, the yard drawing, the checks and the range', () => {
    const v = view({});
    renderVerdict(el, v);
    expect(el.querySelector('h2')!.textContent).toBe(verdictHeadline(v.rec));
    expect(el.querySelector('.mo-verdict__yard svg')).not.toBeNull();
    expect(Array.from(el.querySelectorAll('.mo-verdict__checks li')).map((li) => li.textContent)).toEqual(verdictChecks(v.rec));
    expect(parts(el.querySelector('.mo-verdict__range')!)).toEqual(RANGE_PARTS);
  });

  it('lists the open items under To confirm, and has no To confirm without them', () => {
    const v = view({});
    renderVerdict(el, { ...v, rec: withCheck(v.rec, ['zip', 'truckAccess']) });
    const confirm = el.querySelector('.mo-verdict__confirm')!;
    expect(confirm.querySelector('h3')!.textContent).toBe('To confirm');
    expect(Array.from(confirm.querySelectorAll('li')).map((li) => li.textContent))
      .toEqual([toCheckText('zip'), toCheckText('truckAccess')]);
    expect(text(confirm)).toContain(TALK_FIRST_LINE);
    renderVerdict(el, { ...v, rec: withCheck(v.rec, []) });
    expect(el.querySelector('.mo-verdict__confirm')).toBeNull();
    expect(text(el)).not.toContain('To confirm');
  });

  it('talk shows no price line and puts Let\'s talk first', () => {
    const v = view(FIXTURES.talk);
    expect(v.rec.method).toBe('talk');
    renderVerdict(el, v);
    expect(el.querySelector('h2')!.textContent).toBe("Your yard needs a closer look. Let's talk it through.");
    expect(el.querySelector('.mo-verdict__range')).toBeNull();
    expect(text(el)).not.toMatch(/\$\d/);
    const actions = Array.from(el.querySelectorAll('.mo-verdict__actions button'));
    expect(actions.map((b) => b.textContent)).toEqual(["Let's talk", 'Get my full quote']);
    expect(actions[0]!.className).toContain('mo-btn--primary');
  });

  it('shows the unpriced line and the ZIP hint', () => {
    renderVerdict(el, view({}, { range: { kind: 'unpriced' } }));
    expect(el.querySelector('.mo-verdict__range')!.textContent).toBe("We'll confirm your price on a quick call.");
    renderVerdict(el, view({}, { range: { ...RANGE, zipKnown: false } as VerdictRange }));
    expect(text(el)).toContain('Add your ZIP for a closer number.');
  });

  it('Get my full quote is primary with no open items, reversed with them', () => {
    const v = view({});
    renderVerdict(el, { ...v, rec: withCheck(v.rec, []) });
    let actions = Array.from(el.querySelectorAll('.mo-verdict__actions button'));
    expect(actions.map((b) => b.textContent)).toEqual(['Get my full quote', "Let's talk"]);
    expect(actions[0]!.className).toContain('mo-btn--primary');
    expect(actions[1]!.className).toContain('mo-btn--secondary');
    renderVerdict(el, { ...v, rec: withCheck(v.rec, ['zip']) });
    actions = Array.from(el.querySelectorAll('.mo-verdict__actions button'));
    expect(actions.map((b) => b.textContent)).toEqual(["Let's talk", 'Get my full quote']);
  });

  it('has no Save, no Print and no photo buttons', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      renderVerdict(el, view(answers, { saved: true }));
      const labels = Array.from(el.querySelectorAll('button')).map((b) => b.textContent);
      expect(labels, name).toEqual(expect.arrayContaining(['Get my full quote', "Let's talk", 'Back']));
      expect(labels.length, name).toBe(3);
      expect(text(el), name).not.toMatch(/Save my plan|Print|photo/i);
    }
  });

  it('buttons emit minio:cta and minio:back', () => {
    renderVerdict(el, view({}));
    const cta = listen(el, 'minio:cta');
    const back = listen(el, 'minio:back');
    button(el, 'Get my full quote').click();
    button(el, "Let's talk").click();
    button(el, 'Back').click();
    expect(cta).toEqual(['design', 'talk']);
    expect(back).toHaveLength(1);
  });

  it('says the plan is in the inbox only after a save', () => {
    renderVerdict(el, view({}, { saved: false }));
    expect(text(el)).not.toContain('Your plan is in your inbox.');
    renderVerdict(el, view({}, { saved: true }));
    expect(el.querySelector('.mo-verdict__saved')!.textContent).toBe('Your plan is in your inbox.');
  });

  it('keeps the step-by-step plan in a closed details, with the lead time and coverage', () => {
    const seattle = lookupLocation('98101')!;
    const v = view({}, { location: seattle });
    renderVerdict(el, v);
    const details = el.querySelector('details')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')!.textContent).toBe('See your step-by-step plan');
    expect(details.querySelectorAll('.mo-plan__steps > li').length).toBeGreaterThanOrEqual(3);
    expect(details.querySelector('.mo-plan__steps')!.textContent).not.toMatch(/\$\d/);
    expect(text(el)).toContain(leadTimeText(v.lead));
    expect(text(el)).toContain(coverageText(seattle));
  });

  it('the only prices on the screen are in the price block', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      renderVerdict(el, view(answers));
      el.querySelector('.mo-verdict__range')?.remove();
      expect(text(el), name).not.toMatch(/\$\d/);
    }
  });
});
