// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderQuestion } from '../../src/assessment/ui/question-view';
import { BASE_EXPLAINER, PANEL_EXPLAINER, POWER_EXPLAINER, questionCopy } from '../../src/assessment/ui/questions-copy';
import { averageLine, startsAtLine } from '../../src/assessment/ui/copy';
import { NO_DRAWING, baseOptionsDrawing, drawing, panelDrawing, powerOptionsDrawing } from '../../src/assessment/ui/drawings';
import { QUESTION_ORDER } from '../../src/assessment/core/questions';
import type { ModelId, QuestionId } from '../../src/assessment/core/types';

type View = Parameters<typeof renderQuestion>[1];

function render(over: Partial<View> = {}): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  renderQuestion(el, {
    id: 'pathWidth', model: 'twelve', qty: 1, amps: 30, value: undefined, canGoBack: false, ...over,
  });
  return el;
}

const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');
/** An SVG string as the DOM serializes it, to compare with an element's innerHTML. */
const serialized = (svg: string) => { const d = document.createElement('div'); d.innerHTML = svg; return d.innerHTML; };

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

describe('renderQuestion', () => {
  it('renders title, drawing, options and help collapsed', () => {
    const el = render();
    const labels = Array.from(el.querySelectorAll('button')).map((b) => b.textContent);
    expect(labels).toContain('10 ft or wider');
    expect(labels).toContain("I'm not sure");
    const details = el.querySelector('details');
    expect(details).not.toBeNull();
    expect(details!.open).toBe(false);
    expect(details!.querySelector('summary')!.textContent).toBe('What does this mean, and how do I measure it?');
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.querySelector('h2')!.textContent).toBe(questionCopy('pathWidth', 'twelve').title);
  });

  it('clicking an option dispatches minio:answer', () => {
    const el = render();
    const events = listen(el, 'minio:answer');
    button(el, 'Narrower than 10 ft').click();
    expect(events).toEqual([{ id: 'pathWidth', value: 'narrow' }]);
  });

  it('marks the selected option', () => {
    const el = render({ value: 'wide' });
    expect(button(el, '10 ft or wider').getAttribute('aria-pressed')).toBe('true');
    expect(button(el, 'Narrower than 10 ft').getAttribute('aria-pressed')).toBe('false');
  });

  it('progress line shows the group only, and no screen counts questions', () => {
    const el = render({ id: 'turn' });
    expect(text(el.querySelector('.mo-q__progress')!)).toBe('Getting it there');
    expect(text(render({ id: 'panelRoute' }).querySelector('.mo-q__progress')!)).toBe('Power');
    for (const id of QUESTION_ORDER) expect(text(render({ id })), id).not.toMatch(/Question \d/);
  });

  it('draws the question for the model shown', () => {
    const el = render({ id: 'pathWidth', model: 'sixteen' });
    expect(el.querySelector('.mo-q__art')!.innerHTML).toBe(serialized(drawing('pathWidth', 'sixteen')));
    expect(el.querySelector('.mo-q__art')!.innerHTML).not.toBe(serialized(drawing('pathWidth', 'twelve')));
  });

  it('help lists the numbered steps', () => {
    const el = render({ id: 'pathWidth', model: 'sixteen' });
    const steps = questionCopy('pathWidth', 'sixteen').steps;
    const items = Array.from(el.querySelectorAll('.mo-q__help ol li')).map((li) => li.textContent);
    expect(items.length).toBe(steps.length);
    expect(items).toEqual(steps);
    expect(el.querySelector('.mo-q__help p')!.textContent).toBe(questionCopy('pathWidth', 'sixteen').help);
  });

  it('panel question shows the explainer and its drawing', () => {
    const el = render({ id: 'panelDistance' });
    expect(text(el)).toContain("What's an electrical panel?");
    for (const p of PANEL_EXPLAINER.paragraphs) expect(text(el)).toContain(p);
    const explainer = el.querySelector('.mo-q__explainer')!;
    expect(explainer.closest('details')).not.toBeNull();
    expect(explainer.querySelector('.mo-q__art')!.innerHTML).toBe(serialized(panelDrawing()));
  });

  it('only the panel question has the explainer', () => {
    for (const id of QUESTION_ORDER.filter((q) => q !== 'panelDistance')) {
      expect(text(render({ id })), id).not.toContain("What's an electrical panel?");
    }
  });

  it('the power help shows the two ways power gets to the pod, with their drawing', () => {
    const el = render({ id: 'panelDistance', amps: 50 });
    const ex = Array.from(el.querySelectorAll('.mo-q__explainer')).find((x) => text(x).includes(POWER_EXPLAINER.title))!;
    expect(ex.closest('details')).not.toBeNull();
    expect(ex.querySelector('.mo-q__art')!.innerHTML).toBe(serialized(powerOptionsDrawing()));
    expect(Array.from(ex.querySelectorAll('li')).map((li) => li.textContent)).toEqual(POWER_EXPLAINER.items);
    expect(POWER_EXPLAINER.items.length).toBe(2);
    expect(POWER_EXPLAINER.items[0]).toMatch(/outlet/i);
    expect(POWER_EXPLAINER.items[0]).toMatch(/cord/i);
    expect(POWER_EXPLAINER.items[1]).toMatch(/buried|underground/i);
    expect(text(ex)).not.toMatch(/(30|50) ?a|amp|volt/i);
  });

  it('the base help shows the five kinds of base, with their drawing', () => {
    const el = render({ id: 'existingBase' });
    const ex = Array.from(el.querySelectorAll('.mo-q__explainer')).find((x) => text(x).includes(BASE_EXPLAINER.title))!;
    expect(ex.closest('details')).not.toBeNull();
    expect(ex.querySelector('.mo-q__art')!.innerHTML).toBe(serialized(baseOptionsDrawing()));
    const items = Array.from(ex.querySelectorAll('li')).map((li) => li.textContent!);
    expect(items).toEqual(BASE_EXPLAINER.items);
    expect(items.length).toBe(5);
    for (const [i, word] of ['gravel', 'slab', 'deck', 'raised', 'ground'].entries()) expect(items[i]!.toLowerCase()).toContain(word);
  });

  it('the power and base explainers appear on no other question', () => {
    for (const id of QUESTION_ORDER.filter((q) => q !== 'panelDistance' && q !== 'existingBase')) {
      const t = text(render({ id }));
      expect(t, id).not.toContain(POWER_EXPLAINER.title);
      expect(t, id).not.toContain(BASE_EXPLAINER.title);
    }
  });

  it('shows Back only when it can go back, and dispatches minio:back', () => {
    expect(Array.from(render().querySelectorAll('button')).some((b) => b.textContent === 'Back')).toBe(false);
    const el = render({ canGoBack: true });
    const events = listen(el, 'minio:back');
    button(el, 'Back').click();
    expect(events).toHaveLength(1);
  });

  it('zip accepts a valid code', () => {
    const el = render({ id: 'zip' });
    const answers = listen(el, 'minio:answer');
    const input = el.querySelector('input')!;
    input.value = '98101';
    button(el, 'Next').click();
    expect(answers).toEqual([{ id: 'zip', value: '98101' }]);
  });

  it('zip rejects an unrecognized code with an error and no event', () => {
    const el = render({ id: 'zip' });
    const answers = listen(el, 'minio:answer');
    const input = el.querySelector('input')!;
    input.value = '1234';
    button(el, 'Next').click();
    expect(answers).toEqual([]);
    expect(el.textContent).toContain("We couldn't find that ZIP or postal code.");
  });

  it('zip shows the saved value and skip dispatches minio:next without an answer', () => {
    const el = render({ id: 'zip', value: '98101' });
    expect(el.querySelector('input')!.value).toBe('98101');
    const answers = listen(el, 'minio:answer');
    const next = listen(el, 'minio:next');
    button(el, 'Skip for now').click();
    expect(next).toHaveLength(1);
    expect(answers).toEqual([]);
  });

  it('treats a saved or typed ZIP as text, never as markup', () => {
    const el = render({ id: 'zip', value: '<b>x</b>' });
    const input = el.querySelector('input')!;
    expect(input.value).toBe('<b>x</b>');
    expect(el.querySelector('b')).toBeNull();
    input.value = '<b>y</b>';
    button(el, 'Next').click();
    expect(el.querySelector('b')).toBeNull();
    expect(el.querySelector('.mo-q__error')!.textContent).toBe("We couldn't find that ZIP or postal code.");
  });

  it('path width labels cover exactly the minimum width', () => {
    const labels = questionCopy('pathWidth', 'sixteen').options.map((o) => o.label);
    expect(labels).toContain('12 ft or wider');
    expect(labels).toContain('Narrower than 12 ft');
  });

  it('shows Next once the question has an answer, and Next dispatches minio:next', () => {
    expect(Array.from(render().querySelectorAll('button')).some((b) => b.textContent === 'Next')).toBe(false);
    const el = render({ value: 'unsure' });
    const next = listen(el, 'minio:next');
    const answers = listen(el, 'minio:answer');
    button(el, 'Next').click();
    expect(next).toHaveLength(1);
    expect(answers).toEqual([]);
    expect(el.querySelector('details')!.open).toBe(true);
    expect(button(render({ value: 'wide' }), 'Next')).toBeTruthy();
  });

  it('links the base spec from the base questions, for the model shown', () => {
    for (const id of ['existingBase', 'groundFlat'] as const) {
      const el = render({ id, model: 'sixteen' });
      const links = el.querySelectorAll('details a');
      expect(links, id).toHaveLength(1);
      const a = links[0] as HTMLAnchorElement;
      expect(a.getAttribute('href'), id).toBe('contractor/base.html?model=sixteen');
      expect(a.target).toBe('_blank');
      expect(a.rel).toContain('noopener');
      expect(a.textContent).toBe('Get the base spec for your contractor');
    }
  });

  it('links the power spec from the panel question, with the standard door', () => {
    const el = render({ id: 'panelDistance', model: 'twelve' });
    const a = el.querySelector('details a') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('contractor/power.html?model=twelve&door=standard&amps=30');
    expect(a.target).toBe('_blank');
    expect(a.textContent).toBe('Get the power spec for your contractor');
  });

  it('has no spec link on the other questions', () => {
    for (const id of QUESTION_ORDER.filter((q) => !['existingBase', 'groundFlat', 'panelDistance'].includes(q))) {
      expect(render({ id }).querySelector('details a'), id).toBeNull();
    }
  });

  it('uses the model for model-dependent labels', () => {
    const el = render({ id: 'overhead', model: 'station' });
    expect(button(el, 'Nothing lower than 13 ft')).toBeTruthy();
  });
});

describe('budget question', () => {
  const budget = (over: Partial<View> = {}) => render({ id: 'budget', ...over });

  it('shows what the pod starts at and what most projects average, above "Still interested?"', () => {
    const el = budget({ model: 'sixteen' });
    expect(text(el)).toContain('The Sixteen starts at $33,900.');
    expect(text(el)).toContain("Most Sixteen projects run around $52,000 if the pod needs permits and we handle them, or $46,000 if the permit package isn't purchased or needed.");
    expect(el.querySelector('h2')!.textContent).toBe('Still interested?');
    const range = el.querySelector('.mo-q__range')!;
    const options = el.querySelector('[data-question="budget"]')!;
    expect(range.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el.querySelector('svg')).toBeNull();
    expect(el.querySelector('details')).toBeNull();
  });

  it('times both lines by the pod count', () => {
    const el = budget({ model: 'sixteen', qty: 2 });
    expect(text(el)).toContain('2 Sixteens start at $67,800.');
    expect(text(el)).toContain('For 2 pods, that is around $104,000 with our permit package, or $92,000 without it.');
  });

  it('offers the four answers and dispatches minio:answer', () => {
    const el = budget();
    const group = el.querySelector<HTMLElement>('[data-question="budget"]')!;
    const events = listen(el, 'minio:answer');
    expect(Array.from(group.querySelectorAll('button')).map((b) => b.textContent))
      .toEqual(['Yes', "It's a stretch", "It's more than I planned", 'Not sure yet']);
    button(group, "It's a stretch").click();
    button(group, 'Not sure yet').click();
    expect(events).toEqual([{ id: 'budget', value: 'stretch' }, { id: 'budget', value: 'unsure' }]);
  });

  it('then asks when and about other quotes, on the same screen', () => {
    const el = budget();
    const when = el.querySelector<HTMLElement>('[data-question="when"]')!;
    const quote = el.querySelector<HTMLElement>('[data-question="otherQuote"]')!;
    expect(text(el)).toContain('When do you want it?');
    expect(text(el)).toContain('Have you gotten other quotes?');
    expect(Array.from(when.querySelectorAll('button')).map((b) => b.textContent))
      .toEqual(['As soon as possible', 'In 1 to 3 months', 'In 3 to 6 months', 'Later than that', 'Just exploring']);
    expect(Array.from(quote.querySelectorAll('button')).map((b) => b.textContent)).toEqual(['Yes', 'Not yet']);
    const budgetGroup = el.querySelector('[data-question="budget"]')!;
    expect(budgetGroup.compareDocumentPosition(when) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(when.compareDocumentPosition(quote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('clicking a when or quote option dispatches minio:answer for that id', () => {
    const el = budget();
    const events = listen(el, 'minio:answer');
    button(el.querySelector<HTMLElement>('[data-question="when"]')!, 'As soon as possible').click();
    button(el.querySelector<HTMLElement>('[data-question="otherQuote"]')!, 'Yes').click();
    expect(events).toEqual([{ id: 'when', value: 'asap' }, { id: 'otherQuote', value: 'yes' }]);
  });

  it('marks the picks already made', () => {
    const el = budget({ value: 'yes', when: '1to3', otherQuote: 'no' });
    const pressed = (id: string) => Array.from(el.querySelectorAll(`[data-question="${id}"] button[aria-pressed="true"]`))
      .map((b) => b.textContent);
    expect(pressed('budget')).toEqual(['Yes']);
    expect(pressed('when')).toEqual(['In 1 to 3 months']);
    expect(pressed('otherQuote')).toEqual(['Not yet']);
  });

  it('shows Continue with nothing picked (the screen is all optional), and it dispatches minio:next', () => {
    const empty = budget({});
    const emptyEvents = listen(empty, 'minio:next');
    button(empty, 'Continue').click();
    expect(emptyEvents).toHaveLength(1);
    const none = budget({ when: 'asap', otherQuote: 'yes' });
    expect(Array.from(none.querySelectorAll('button')).filter((b) => b.textContent === 'Continue')).toHaveLength(1);
    const el = budget({ value: 'unsure' });
    const events = listen(el, 'minio:next');
    button(el, 'Continue').click();
    expect(events).toHaveLength(1);
    expect(Array.from(el.querySelectorAll('button')).some((b) => b.textContent === 'Next')).toBe(false);
  });

  it('shows the lines for each model', () => {
    expect(text(budget({ model: 'twelve' }))).toContain(startsAtLine('twelve', 1));
    expect(text(budget({ model: 'station' }))).toContain(averageLine('station', 1));
  });

  for (const model of ['sixteen', 'station'] as const) {
    it(`over on the ${model} shows the Twelve's lines times the pod count and a switch that dispatches minio:switch-model`, () => {
      const el = budget({ model, value: 'over', qty: 2 });
      const offer = el.querySelector('.mo-q__range--offer')!;
      expect(text(offer)).toContain('2 Twelves start at $56,900.');
      expect(text(offer)).toContain('For 2 pods, that is around $92,000 with our permit package, or $78,000 without it.');
      const events = listen(el, 'minio:switch-model');
      button(el, 'Switch to the Twelve').click();
      expect(events).toEqual(['twelve']);
    });
  }

  it('shows no switch on the Twelve, or for any other answer', () => {
    const twelve = budget({ model: 'twelve', value: 'over' });
    expect(Array.from(twelve.querySelectorAll('button')).some((b) => b.textContent?.startsWith('Switch to'))).toBe(false);
    for (const value of ['yes', 'stretch', 'unsure']) {
      const el = budget({ model: 'sixteen', value });
      expect(text(el), value).not.toContain(startsAtLine('twelve', 1));
      expect(Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.startsWith('Switch to')), value).toBe(false);
    }
  });
});

// accessNotes is free text with nothing to measure: no help, no steps.
const NO_HELP: QuestionId[] = ['accessNotes'];

describe('copy and drawings', () => {
  const models: ModelId[] = ['twelve', 'sixteen', 'station'];

  it('every question has copy and a drawing', () => {
    for (const id of QUESTION_ORDER) {
      for (const model of models) {
        const c = questionCopy(id, model);
        expect(c.title.length, id).toBeGreaterThan(0);
        if (!NO_HELP.includes(id)) expect(c.help.length, id).toBeGreaterThan(0);
        if (c.kind === 'text') continue;
        if (id !== 'zip') {
          expect(c.options.map((o) => o.label), id).toContain(id === 'budget' ? 'Not sure yet' : "I'm not sure");
          expect(c.options.length, id).toBeGreaterThanOrEqual(2);
          // The spec's 2 to 5 answers; the inside checkboxes have 6 since the dry kitchenette (Fred, 2026-12-14).
          expect(c.options.length, id).toBeLessThanOrEqual(id === 'inside' ? 6 : 5);
        }
      }
      if (id === 'budget' || NO_HELP.includes(id)) continue; // the price screen has its price lines, not a drawing
      if ((NO_DRAWING as readonly string[]).includes(id)) continue; // surface: drawn in Task 10
      const svg = drawing(id, 'sixteen');
      expect(svg.startsWith('<svg'), id).toBe(true);
      expect(svg, id).toContain('role="img"');
      expect(svg, id).toContain('aria-label=');
    }
  });

  it('only the base and panel questions carry a spec link', () => {
    expect(questionCopy('existingBase', 'twelve').specLink).toBe('base');
    expect(questionCopy('groundFlat', 'twelve').specLink).toBe('base');
    expect(questionCopy('panelDistance', 'twelve').specLink).toBe('power');
    expect(questionCopy('panelRoute', 'twelve').specLink).toBeUndefined();
  });

  it('uses the model name and the shared constants in copy', () => {
    expect(questionCopy('overhead', 'sixteen').title).toContain('12 ft');
    expect(questionCopy('overhead', 'station').title).toContain('13 ft');
    expect(questionCopy('kitAccess', 'twelve').title).toContain('3 ft');
    expect(questionCopy('groundFlat', 'twelve').options.map((o) => o.label).join(' ')).toContain('¼ in. per foot');
  });

  it('keeps permits, HOA and setbacks out of every question', () => {
    const ids: QuestionId[] = QUESTION_ORDER;
    for (const id of ids) {
      const c = questionCopy(id, 'sixteen');
      const text = [c.title, c.help, ...c.options.map((o) => o.label)].join(' ').toLowerCase();
      expect(text, id).not.toMatch(/permit|hoa|setback/);
    }
  });
});

describe('the free-text question (access notes)', () => {
  it('free text: a textarea of at most 500 characters, a Skip button and a Next button', () => {
    expect(questionCopy('accessNotes', 'sixteen').kind).toBe('text');
    const el = render({ id: 'accessNotes' });
    const area = el.querySelector('textarea')!;
    expect(area).not.toBeNull();
    expect(area.maxLength).toBe(500);
    expect(area.getAttribute('aria-labelledby')).toBe('mo-q-title');
    expect(() => button(el, 'Skip')).not.toThrow();
    expect(() => button(el, 'Next')).not.toThrow();
  });

  it('Next stores what was typed', () => {
    const el = render({ id: 'accessNotes' });
    const answers = listen(el, 'minio:answer');
    el.querySelector('textarea')!.value = 'The door must face the garden';
    button(el, 'Next').click();
    expect(answers).toEqual([{ id: 'accessNotes', value: 'The door must face the garden' }]);
  });

  it('keeps what was typed when the question is shown again', () => {
    const el = render({ id: 'accessNotes', value: 'The door must face the garden' });
    expect(el.querySelector('textarea')!.value).toBe('The door must face the garden');
  });

  it('Skip stores an empty answer, even over text that was typed', () => {
    const el = render({ id: 'accessNotes' });
    const answers = listen(el, 'minio:answer');
    el.querySelector('textarea')!.value = 'something';
    button(el, 'Skip').click();
    expect(answers).toEqual([{ id: 'accessNotes', value: '' }]);
  });

  it('a typed "unsure" is stored like any other text', () => {
    const el = render({ id: 'accessNotes' });
    const answers = listen(el, 'minio:answer');
    el.querySelector('textarea')!.value = 'unsure';
    button(el, 'Next').click();
    expect(answers).toEqual([{ id: 'accessNotes', value: 'unsure' }]);
  });

  it('never stores more than 500 characters', () => {
    const el = render({ id: 'accessNotes' });
    const answers = listen(el, 'minio:answer') as { value: string }[];
    el.querySelector('textarea')!.value = 'x'.repeat(600);
    button(el, 'Next').click();
    expect(answers[0]!.value).toHaveLength(500);
  });

  it('shows text as text, never as markup', () => {
    const el = render({ id: 'accessNotes', value: '<img src=x onerror=alert(1)><b>hi</b>' });
    expect(el.querySelector('textarea')!.value).toBe('<img src=x onerror=alert(1)><b>hi</b>');
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('b')).toBeNull();
  });
});

describe('renderQuestion: the "multi" kind (what is inside)', () => {
  const box = (el: HTMLElement, label: string): HTMLInputElement => {
    const i = Array.from(el.querySelectorAll<HTMLInputElement>('.mo-q__check input')).find((x) => x.parentElement?.textContent === label);
    if (!i) throw new Error(`no checkbox "${label}"`);
    return i;
  };
  const LABEL = Object.fromEntries(questionCopy('inside', 'sixteen').options.map((o) => [o.value, o.label]));
  const ticked = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLInputElement>('.mo-q__check input'))
    .filter((i) => i.checked).map((i) => i.parentElement!.textContent);
  const draw = (over: Partial<View> = {}) => render({ id: 'inside', model: 'sixteen', ...over });

  it('shows one checkbox per option and Next disabled until something is ticked', () => {
    const el = draw();
    expect(el.querySelectorAll('.mo-q__check input[type="checkbox"]')).toHaveLength(6);
    expect(button(el, 'Next').disabled).toBe(true);
    box(el, LABEL.kitchenette!).click();
    expect(button(el, 'Next').disabled).toBe(false);
  });

  it('pre-ticks the stored selection', () => {
    expect(ticked(draw({ value: ['half', 'kitchenette'] }))).toEqual([LABEL.half, LABEL.kitchenette]);
  });

  it('Next sends the whole selection as an array, in option order', () => {
    const el = draw();
    const events = listen(el, 'minio:answer');
    box(el, LABEL.kitchenette!).click();
    box(el, LABEL.half!).click();
    button(el, 'Next').click();
    expect(events).toEqual([{ id: 'inside', value: ['half', 'kitchenette'] }]);
  });

  it('half and shower are exclusive', () => {
    const el = draw();
    box(el, LABEL.half!).click();
    box(el, LABEL.shower!).click();
    expect(ticked(el)).toEqual([LABEL.shower]);
    box(el, LABEL.half!).click();
    expect(ticked(el)).toEqual([LABEL.half]);
  });

  it('the kitchenette with a sink and the dry kitchenette are one or the other', () => {
    const el = draw();
    box(el, LABEL.kitchenette!).click();
    box(el, LABEL.dryKitchenette!).click();
    expect(ticked(el)).toEqual([LABEL.dryKitchenette]);
    box(el, LABEL.half!).click();
    box(el, LABEL.kitchenette!).click();
    expect(ticked(el)).toEqual([LABEL.half, LABEL.kitchenette]);
  });

  it('half or shower stays with the kitchenette', () => {
    const el = draw();
    box(el, LABEL.kitchenette!).click();
    box(el, LABEL.shower!).click();
    expect(ticked(el)).toEqual([LABEL.shower, LABEL.kitchenette]);
  });

  it('"None of these" and "Not sure" clear the others, and picking something else clears them', () => {
    const el = draw({ value: ['half', 'kitchenette'] });
    box(el, LABEL.none!).click();
    expect(ticked(el)).toEqual([LABEL.none]);
    box(el, LABEL.unsure!).click();
    expect(ticked(el)).toEqual([LABEL.unsure]);
    box(el, LABEL.half!).click();
    expect(ticked(el)).toEqual([LABEL.half]);
    box(el, LABEL.none!).click();
    box(el, LABEL.kitchenette!).click();
    expect(ticked(el)).toEqual([LABEL.kitchenette]);
  });

  it('unticking everything disables Next again', () => {
    const el = draw({ value: ['half'] });
    box(el, LABEL.half!).click();
    expect(button(el, 'Next').disabled).toBe(true);
  });

  it('has a single Next button', () => {
    expect(Array.from(draw({ value: ['half'] }).querySelectorAll('button')).filter((b) => b.textContent === 'Next')).toHaveLength(1);
  });

  it('links the power spec with the amperage it was given', () => {
    const a = render({ id: 'panelDistance', amps: 50 }).querySelector('details a') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('contractor/power.html?model=twelve&door=standard&amps=50');
  });
});
