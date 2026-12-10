// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderCard, type CardView } from '../../src/assessment/ui/card';
import {
  REP_LIST_TITLE, coverageText, describeChange, formatMoney, headline, leadTimeText, pillText,
  noteText, toCheckText, reasonText,
} from '../../src/assessment/ui/copy';
import { FIXTURES } from './fixtures';
import { recommend } from '../../src/assessment/core/rules';
import { leadTime } from '../../src/assessment/core/pricing';
import { lookupLocation } from '../../src/assessment/core/location';
import type { Answers, Location, ModelId, PlannerSnapshot, Recommendation } from '../../src/assessment/core/types';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1, objects: [],
};

function loc(zip: string): Location {
  const l = lookupLocation(zip);
  if (!l) throw new Error(`test setup: no location for ${zip}`);
  return l;
}

function view(answers: Answers = {}, location: Location | null = null, model?: ModelId,
  change: CardView['change'] = null, snap: PlannerSnapshot = snapshot, open = false): CardView {
  const rec = recommend(snap, answers, model);
  return { rec, lead: leadTime(rec, location), location, change, open };
}

function render(v: CardView): HTMLElement {
  const el = document.createElement('div');
  document.body.appendChild(el);
  renderCard(el, v);
  return el;
}

const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');
const button = (el: HTMLElement, label: string): HTMLButtonElement => {
  const b = Array.from(el.querySelectorAll('button')).find(x => x.textContent?.trim() === label);
  if (!b) throw new Error(`no button "${label}"`);
  return b;
};

describe('renderCard', () => {
  it('renders the starting card', () => {
    const v = view();
    const el = render(v);
    const t = text(el);
    expect(el.querySelector('.mo-card__title')!.textContent).toBe(headline(v.rec));
    expect(t).toContain('Delivery: tilt trailer');
    expect(t).toContain('Base: gravel pad');
    expect(t).toContain(coverageText(null));
    expect(t).toContain('Ready to ship about 5–6 weeks after we receive payment');
    const img = el.querySelector('img');
    expect(img?.getAttribute('src')).toBe('assets/models/sixteen.jpg');
    expect(img?.getAttribute('alt')).toBe('The Sixteen');
  });

  it('shows the change line', () => {
    const v = view({ truckAccess: 'no' }, null, undefined, { what: 'truck + shed mule delivery', why: 'a truck cannot reach' });
    const t = text(render(v));
    expect(t).toContain('Changed: truck + shed mule delivery. Why: a truck cannot reach');
  });

  it('shows no change line when there is no change', () => {
    expect(text(render(view()))).not.toContain('Changed:');
  });

  it('shows the change line in the phone bar too', () => {
    const v = view({ truckAccess: 'no' }, null, undefined, { what: 'truck + shed mule delivery', why: 'a truck cannot reach' });
    const bar = render(v).querySelector('.mo-card__bar')!;
    expect(text(bar)).toContain('Changed: truck + shed mule delivery. Why: a truck cannot reach');
    expect(render(view()).querySelector('.mo-card__bar .mo-card__bar-change')).toBeNull();
  });

  it('talk mode shows the closer-look headline', () => {
    const el = render(view({ truckAccess: 'no', overhead: 'other', powerLines: 'yes', kitAccess: 'no' }));
    const t = text(el);
    expect(t).not.toContain("We'll work this out with you");
    expect(t).not.toContain('Delivery and site prep');
    expect(t).toContain("Your yard needs a closer look. Let's work out the best way in together.");
  });

  it('card title is the headline and the rep-list heading is renamed', () => {
    const v = view({ truckAccess: 'no', inside: ['half'], existingBase: 'none', groundFlat: 'unsure' });
    const el = render(v);
    expect(el.querySelector('h2')!.textContent).toBe(headline(v.rec));
    expect(el.querySelector('h2')!.textContent).toBe(
      "You can have a Sixteen delivered by truck and shed mule. You'll need a gravel pad, an outdoor outlet and a plumber for the bathroom.",
    );
    expect(el.querySelector('.mo-card__tocheck h3')!.textContent).toBe(REP_LIST_TITLE);
    expect(text(el)).not.toContain('To check');
  });

  it('has no call-to-action buttons: they live on Your plan', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      const el = render(view(answers));
      const labels = Array.from(el.querySelectorAll('button')).map((b) => b.textContent?.trim());
      for (const gone of ['Get my quote', "Let's talk", 'Design my pod', 'Save my plan']) {
        expect(labels, name).not.toContain(gone);
      }
      expect(el.querySelector('.mo-card__actions, .mo-card__bar-actions'), name).toBeNull();
    }
  });

  it('shows no price anywhere, with every recommendation and location', () => {
    for (const [name, answers] of Object.entries(FIXTURES)) {
      for (const zip of [null, '98101', '99501', '59001']) {
        const el = render(view(answers, zip === null ? null : loc(zip)));
        expect(text(el), `${name} ${zip}`).not.toMatch(/\$\d/);
        expect(el.querySelector('details'), `${name} ${zip}`).toBeNull();
      }
    }
  });

  it('renders the timing note, in the card and nowhere else twice', () => {
    const v = view({ when: 'asap' });
    const el = render(v);
    expect(text(el.querySelector('.mo-card__notes')!)).toContain(noteText('timing', v.lead));
    expect(text(render(view({ when: '1to3' })))).not.toContain(noteText('timing', v.lead));
  });

  it('switch model button appears with the twelve shower note', () => {
    const v = view({ inside: ['shower'] }, null, 'twelve');
    const el = render(v);
    expect(text(el)).toContain('The Twelve fits a half bath only');
    let detail: string | null = null;
    el.addEventListener('minio:switch-model', e => { detail = (e as CustomEvent<string>).detail; });
    button(el, 'Switch to the Sixteen').click();
    expect(detail).toBe('sixteen');
  });

  it('has no switch button without the twelve shower note', () => {
    const el = render(view({ inside: ['half'] }, null, 'twelve'));
    expect(Array.from(el.querySelectorAll('button')).some(b => b.textContent === 'Switch to the Sixteen')).toBe(false);
  });

  it('clearance note links back to the yard planner', () => {
    const crowded: PlannerSnapshot = { ...snapshot, podX: 8.5 }; // 0.5 ft from the yard edge
    const el = render(view({}, null, undefined, null, crowded));
    expect(text(el)).toContain('Leave about 3 ft clear around the pod for installation and service');
    let fired = false;
    el.addEventListener('minio:edit-yard', () => { fired = true; });
    const link = Array.from(el.querySelectorAll('a, button')).find(x => x.textContent === 'Adjust in the yard planner') as HTMLElement | undefined;
    if (!link) throw new Error('no yard link');
    link.click();
    expect(fired).toBe(true);
  });

  it('lists the rep list and notes', () => {
    const el = render(view({ truckAccess: 'unsure', pathGround: 'soft' }));
    const heading = Array.from(el.querySelectorAll('h3, h4')).find(h => h.textContent === REP_LIST_TITLE);
    expect(heading).toBeTruthy();
    const items = el.querySelectorAll('.mo-card__tocheck li');
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toBe(toCheckText('truckAccess'));
    expect(text(el.querySelector('.mo-card__notes')!)).toContain(noteText('softGround'));
    expect(text(el)).not.toContain('panel upgrade');
  });

  it('shows no rep list when there is nothing to check', () => {
    const el = render(view());
    expect(text(el)).not.toContain(REP_LIST_TITLE);
    expect(el.querySelector('.mo-card__tocheck')).toBeNull();
  });

  it('shows the coverage label for the location', () => {
    expect(text(render(view({}, loc('98101'))))).toContain('Mini·O arranges local contractors in your area.');
  });

  it('has no contractor links, since they live in the plan steps', () => {
    const outside = loc('59001'); // Montana: not an install area
    expect(outside.inCoverage).toBe(false);
    for (const el of [render(view({}, outside)), render(view({}, loc('98101')))]) {
      expect(el.querySelectorAll('a[href^="contractor/"]')).toHaveLength(0);
    }
    expect(text(render(view({}, outside)))).toContain(coverageText(outside));
  });

  it('collapses on small screens with an aria-expanded toggle', () => {
    const el = render(view());
    const toggles: unknown[] = [];
    el.addEventListener('minio:card-toggle', (e) => toggles.push((e as CustomEvent).detail));
    const toggle = el.querySelector('button[aria-expanded]') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(el.dataset.open).toBe('true');
    expect(toggles).toEqual([true]);
    toggle.click();
    expect(toggles).toEqual([true, false]);
  });

  it('takes the open state from the view, not from the last render', () => {
    const el = render(view(undefined, null, undefined, null, snapshot, true));
    expect(el.dataset.open).toBe('true');
    expect(text(el.querySelector('.mo-card__toggle')!)).toContain('Hide details');
    renderCard(el, view());
    expect(el.dataset.open).toBe('false');
    expect((el.querySelector('button[aria-expanded]') as HTMLButtonElement).getAttribute('aria-expanded')).toBe('false');
  });

  it('escapes text instead of injecting markup', () => {
    const v = view({}, null, undefined, { what: '<img src=x onerror=alert(1)>', why: '<b>x</b>' });
    const el = render(v);
    expect(el.querySelector('img[onerror]')).toBeNull();
    expect(el.querySelector('b')).toBeNull();
  });
});

describe('describeChange', () => {
  const a = recommend(snapshot, {});
  it('returns null with no previous recommendation', () => {
    expect(describeChange(null, a)).toBeNull();
  });
  it('returns null when method and base are unchanged', () => {
    expect(describeChange(a, recommend(snapshot, { truckAccess: 'unsure' }))).toBeNull();
  });
  it('names a new method', () => {
    const next = recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow', powerLines: 'no' });
    expect(next.method).toBe('crane');
    const c = describeChange(a, next);
    expect(c?.what).toBe('crane delivery');
    expect(c?.why).toBe(reasonText('pathNarrow'));
  });
  it('names a new base', () => {
    const next = recommend(snapshot, { existingBase: 'none', groundFlat: 'steep' });
    const c = describeChange(a, next);
    expect(c?.what).toBe('a raised base');
    expect(c?.why).toBe(reasonText('steepGround'));
  });
  it('names both when method and base change together', () => {
    const next = recommend(snapshot, { truckAccess: 'no', existingBase: 'slab' });
    const c = describeChange(a, next);
    expect(c?.what).toBe('truck + shed mule delivery and your existing base');
  });
  it('explains a return to the starting option', () => {
    const mule = recommend(snapshot, { truckAccess: 'no' });
    const c = describeChange(mule, a);
    expect(c?.what).toBe('tilt trailer delivery');
    expect(c?.why.length).toBeGreaterThan(0);
  });
});

describe('copy', () => {
  it('formats money', () => {
    expect(formatMoney(7600)).toBe('$7,600');
    expect(formatMoney(0)).toBe('$0');
    expect(formatMoney(1234567)).toBe('$1,234,567');
    expect(() => formatMoney(NaN)).toThrow();
  });

  it('writes pill text', () => {
    const r = (o: Partial<Recommendation>): Recommendation => ({ ...recommend(snapshot, {}), ...o });
    expect(pillText(r({ method: 'shedMule' }))).toEqual({ delivery: 'truck + shed mule', base: 'gravel pad' });
    expect(pillText(r({ method: 'crane', base: 'existing' }))).toEqual({ delivery: 'crane', base: 'your existing base' });
    expect(pillText(r({ method: 'kit', base: 'raised' }))).toEqual({ delivery: 'kit', base: 'raised base, priced in person' });
    expect(pillText(r({ method: 'talk' })).delivery).toBe("let's talk");
  });

  it('writes lead times without dates', () => {
    expect(leadTimeText({ minWeeks: 5, maxWeeks: 5 })).toBe('Ready to ship about 5 weeks after we receive payment');
    expect(leadTimeText({ minWeeks: 5, maxWeeks: 6 })).toBe('Ready to ship about 5–6 weeks after we receive payment');
  });

  it('writes the coverage label without mentioning prices', () => {
    expect(coverageText(null)).toBe('Add your ZIP code to see what delivery looks like where you are.');
    expect(coverageText(loc('98101'))).toBe('Mini·O arranges local contractors in your area.');
    expect(coverageText({ ...loc('98101'), inCoverage: false }))
      .toBe("We don't arrange contractors in your area yet. Your plan is a guide for your own contractor.");
  });

  it('has text for every note, to-check and reason code', () => {
    for (const n of ['softGround', 'twelveHalfBathOnly', 'kitUnloading', 'clearance'] as const) {
      expect(noteText(n).length).toBeGreaterThan(0);
    }
    for (const c of ['zip', 'truckAccess', 'pathWidth', 'turn', 'removable', 'overhead', 'pathGround', 'powerLines',
      'streetDistance', 'kitAccess', 'existingBase', 'groundFlat', 'surface', 'inside', 'panelDistance', 'panelRoute',
      'baseSlab', 'baseGravel', 'baseDeck'] as const) {
      expect(toCheckText(c).length).toBeGreaterThan(0);
    }
    for (const c of ['truckNo', 'pathNarrow', 'pathTurn', 'overheadLow', 'pathSteep', 'powerLines', 'tooFar', 'noKitAccess',
      'existingBase', 'steepGround', 'surfaceGround'] as const) {
      expect(reasonText(c).length).toBeGreaterThan(0);
    }
  });

  it('never writes a date', () => {
    const all = [
      leadTimeText({ minWeeks: 5, maxWeeks: 6 }),
      reasonText('truckNo'), reasonText('noKitAccess'), toCheckText('kitAccess'),
      noteText('kitUnloading'),
    ].join(' ');
    expect(all).not.toMatch(/\b(20\d\d|January|February|March|April|May|June|July|August|September|October|November|December)\b/);
  });
});
