// One question at a time on screen 2 (spec 6.1). Built with createElement and textContent, so
// nothing the client types is ever parsed as HTML. The drawings are the one exception: they are
// constant SVG strings from drawings.ts.
import './question-view.css';
import type { Answers, ModelId, QuestionId } from '../core/types';
import { lookupLocation } from '../core/location';
import { PRICE_SCREEN_EXTRAS, QUESTION_GROUP } from '../core/questions';
import { MODELS } from '../core/data';
import { averageLine, startsAtLine } from './copy';
import { NO_DRAWING, baseOptionsDrawing, drawing, panelDrawing, powerOptionsDrawing } from './drawings';
import { BASE_EXPLAINER, PANEL_EXPLAINER, POWER_EXPLAINER, questionCopy, type QuestionCopy } from './questions-copy';

export interface QuestionView {
  id: QuestionId;
  model: ModelId; // the effective model (after any "Switch to")
  /** How many pods: the price screen times its figures by it. */
  qty: number;
  /** The stored answer: a string, or the ticked options for a "multi" question. */
  value: string | string[] | undefined;
  /** Power for the spec link: 30A, or 50A with a bathroom or kitchenette. */
  amps: 30 | 50;
  canGoBack: boolean;
  /** The picks made on the price screen, under the budget. */
  when?: Answers['when'];
  otherQuote?: Answers['otherQuote'];
}

const TITLE_ID = 'mo-q-title';
const ERROR_ID = 'mo-q-error';
const ZIP_ERROR = "We couldn't find that ZIP or postal code.";

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, className?: string, content?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function emit(el: HTMLElement, type: string, detail?: unknown): void {
  el.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const b = h('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** The stored answer of a one-value question. */
function stringValue(q: QuestionView): string | undefined {
  if (Array.isArray(q.value)) throw new Error(`renderQuestion: "${q.id}" has a list answer but is not a "multi" question`);
  return q.value;
}

function zipControls(el: HTMLElement, q: QuestionView): HTMLElement {
  const wrap = h('div', 'mo-q__zip');

  const input = h('input', 'mo-q__input');
  input.type = 'text';
  input.value = stringValue(q) ?? '';
  input.maxLength = 10;
  input.autocomplete = 'postal-code';
  input.setAttribute('aria-labelledby', TITLE_ID);
  input.setAttribute('aria-describedby', ERROR_ID);
  input.placeholder = 'ZIP or postal code';

  const error = h('p', 'mo-q__error');
  error.id = ERROR_ID;
  error.setAttribute('role', 'alert');

  const submit = (): void => {
    if (lookupLocation(input.value) === null) {
      error.textContent = ZIP_ERROR;
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    emit(el, 'minio:answer', { id: q.id, value: input.value.trim() });
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });

  const row = h('div', 'mo-q__row');
  row.append(
    button('Next', 'mo-q__btn mo-q__btn--primary', submit),
    button('Skip for now', 'mo-q__btn', () => emit(el, 'minio:next')),
  );
  wrap.append(input, error, row);
  return wrap;
}

/** Options that stand alone: ticking one clears the rest. */
const STANDALONE = ['none', 'unsure'];
/** Groups of which only one can be ticked: a half bath or a bath with a shower, and the two kitchenettes. */
const EXCLUSIVE = [['half', 'shower'], ['kitchenette', 'dryKitchenette']];

/** Checkboxes (kind 'multi'): Next stores everything ticked, as a list in option order. */
function multiControls(el: HTMLElement, q: QuestionView, options: QuestionCopy['options']): HTMLElement {
  if (q.value !== undefined && !Array.isArray(q.value)) {
    throw new Error(`renderQuestion: "${q.id}" is a "multi" question but has a single-value answer`);
  }
  const ticked = new Set<string>(q.value ?? []);
  const wrap = h('div', 'mo-q__options mo-q__multi');
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-labelledby', TITLE_ID);
  const next = button('Next', 'mo-q__btn mo-q__btn--primary', () => {
    emit(el, 'minio:answer', { id: q.id, value: options.map((o) => o.value).filter((v) => ticked.has(v)) });
  });
  const inputs = new Map<string, HTMLInputElement>();
  const sync = (): void => {
    for (const [value, input] of inputs) input.checked = ticked.has(value);
    next.disabled = ticked.size === 0;
  };
  for (const opt of options) {
    const label = h('label', 'mo-q__check');
    const input = h('input');
    input.type = 'checkbox';
    input.addEventListener('change', () => {
      if (!input.checked) { ticked.delete(opt.value); sync(); return; }
      if (STANDALONE.includes(opt.value)) ticked.clear();
      else for (const v of STANDALONE) ticked.delete(v);
      for (const group of EXCLUSIVE) if (group.includes(opt.value)) for (const v of group) ticked.delete(v);
      ticked.add(opt.value);
      sync();
    });
    inputs.set(opt.value, input);
    label.append(input, document.createTextNode(opt.label));
    wrap.append(label);
  }
  sync();
  const row = h('div', 'mo-q__row mo-q__next');
  row.append(next);
  wrap.append(row);
  return wrap;
}

const TEXT_MAX = 500;

/** A free-text question (kind 'text'): Next stores what was typed, Skip stores ''. */
function textControls(el: HTMLElement, q: QuestionView): HTMLElement {
  const wrap = h('div', 'mo-q__text');
  const area = h('textarea', 'mo-q__input mo-q__textarea');
  area.value = stringValue(q) ?? '';
  area.maxLength = TEXT_MAX;
  area.rows = 4;
  area.setAttribute('aria-labelledby', TITLE_ID);
  area.placeholder = 'Optional';
  const store = (value: string): void => emit(el, 'minio:answer', { id: q.id, value: value.slice(0, TEXT_MAX) });
  const row = h('div', 'mo-q__row');
  row.append(
    button('Next', 'mo-q__btn mo-q__btn--primary', () => store(area.value)),
    button('Skip', 'mo-q__btn', () => store('')),
  );
  wrap.append(area, row);
  return wrap;
}

/** "What's an electrical panel?" with its drawing, inside the panel question's help (spec 5.1). */
function panelExplainer(): HTMLElement {
  const wrap = h('div', 'mo-q__explainer');
  wrap.append(h('h3', undefined, PANEL_EXPLAINER.title));
  const art = h('div', 'mo-q__art');
  art.innerHTML = panelDrawing(); // constant SVG from drawings.ts, never user input
  wrap.append(art);
  for (const text of PANEL_EXPLAINER.paragraphs) wrap.append(h('p', undefined, text));
  return wrap;
}

/** A titled drawing with its numbered list, inside a question's help (spec 7). The drawing is constant SVG, never user input. */
function listExplainer(content: { title: string; items: string[] }, svg: string): HTMLElement {
  const wrap = h('div', 'mo-q__explainer');
  wrap.append(h('h3', undefined, content.title));
  const art = h('div', 'mo-q__art');
  art.innerHTML = svg;
  wrap.append(art);
  const list = h('ol', 'mo-q__steps');
  for (const item of content.items) list.append(h('li', undefined, item));
  wrap.append(list);
  return wrap;
}

function specLink(kind: 'base' | 'power', q: QuestionView): HTMLElement {
  const p = h('p', 'mo-q__speclink');
  const a = h('a', undefined, `Get the ${kind} spec for your contractor`);
  a.href = kind === 'base'
    ? `contractor/base.html?model=${q.model}`
    : `contractor/power.html?model=${q.model}&door=standard&amps=${q.amps}`; // every pod has the standard door
  a.target = '_blank';
  a.rel = 'noopener';
  p.append(a);
  return p;
}

const PRICE_CARD_ID = 'mo-q-price';

/** The price card above "Still interested?" (spec 5.1): what the pod starts at, what most projects average, and a note. */
function priceCard(q: QuestionView, note: string): HTMLElement {
  const card = h('div', 'mo-q__range');
  card.id = PRICE_CARD_ID;
  card.append(
    h('p', 'mo-q__range-line', startsAtLine(q.model, q.qty)),
    h('p', 'mo-q__range-line', averageLine(q.model, q.qty)),
    h('p', 'mo-q__range-note', note),
  );
  return card;
}

/** After "It's more than I planned" on a bigger pod: the Twelve's lines and the way to switch. */
function smallerPodOffer(el: HTMLElement, qty: number): HTMLElement {
  const offer = h('div', 'mo-q__range mo-q__range--offer');
  offer.append(
    h('p', 'mo-q__range-line', startsAtLine('twelve', qty)),
    h('p', 'mo-q__range-line', averageLine('twelve', qty)),
    button(`Switch to the ${MODELS.twelve.name}`, 'mo-q__btn', () => emit(el, 'minio:switch-model', 'twelve')),
  );
  return offer;
}

/** One of the optional questions under the budget (spec 5.1): a heading and its choice buttons. No Skip: Continue works without it. */
function priceScreenExtra(el: HTMLElement, id: (typeof PRICE_SCREEN_EXTRAS)[number], q: QuestionView): HTMLElement[] {
  const copy = questionCopy(id, q.model);
  const titleId = `mo-q-${id}-title`;
  const title = h('h3', 'mo-q__subtitle', copy.title);
  title.id = titleId;
  const group = h('div', 'mo-q__options');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', titleId);
  group.dataset.question = id;
  for (const opt of copy.options) {
    const b = h('button', 'mo-q__option', opt.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(q[id] === opt.value));
    b.addEventListener('click', () => emit(el, 'minio:answer', { id, value: opt.value }));
    group.append(b);
  }
  return [title, group];
}

export function renderQuestion(el: HTMLElement, q: QuestionView): void {
  const copy = questionCopy(q.id, q.model);
  el.className = 'mo-q';

  const progress = h('p', 'mo-q__progress', QUESTION_GROUP[q.id]);

  const art = h('div', 'mo-q__art');
  const drawn = !(NO_DRAWING as readonly string[]).includes(q.id);
  if (drawn) art.innerHTML = drawing(q.id, q.model); // constant SVG from drawings.ts, never user input

  const title = h('h2', 'mo-q__title', copy.title);
  title.id = TITLE_ID;

  const details = h('details', 'mo-q__help');
  details.append(h('summary', undefined, 'What does this mean, and how do I measure it?'), h('p', undefined, copy.help));
  // Step n matches callout n in the drawing.
  const steps = h('ol', 'mo-q__steps');
  for (const step of copy.steps) steps.append(h('li', undefined, step));
  details.append(steps);
  if (q.id === 'panelDistance') details.append(panelExplainer(), listExplainer(POWER_EXPLAINER, powerOptionsDrawing()));
  if (q.id === 'existingBase') details.append(listExplainer(BASE_EXPLAINER, baseOptionsDrawing()));
  if (copy.specLink) details.append(specLink(copy.specLink, q));

  let controls: HTMLElement;
  if (q.id === 'zip') {
    controls = zipControls(el, q);
  } else if (copy.kind === 'text') {
    controls = textControls(el, q);
  } else if (copy.kind === 'multi') {
    controls = multiControls(el, q, copy.options);
  } else {
    controls = h('div', 'mo-q__options');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-labelledby', TITLE_ID);
    controls.dataset.question = q.id;
    for (const opt of copy.options) {
      const b = h('button', 'mo-q__option', opt.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(q.value === opt.value));
      b.addEventListener('click', () => {
        // "I'm not sure" opens the how-to-measure section (spec 6.2).
        if (opt.value === 'unsure') details.open = true;
        emit(el, 'minio:answer', { id: q.id, value: opt.value });
      });
      controls.append(b);
    }
    if (q.value === 'unsure') details.open = true;
  }

  if (q.id === 'budget') {
    // The price screen: the price card replaces the drawing and the how-to-measure help. Focus lands on
    // the title, which points to the card so a screen reader reads the prices with it.
    title.setAttribute('aria-describedby', PRICE_CARD_ID);
    el.replaceChildren(progress, priceCard(q, copy.help), title, controls);
    if (q.value === 'over' && q.model !== 'twelve') el.append(smallerPodOffer(el, q.qty));
    for (const id of PRICE_SCREEN_EXTRAS) el.append(...priceScreenExtra(el, id, q));
    // Nothing here moves on by itself: Continue does. The whole screen is optional (spec 5.1), so
    // Continue shows with nothing picked and leaves an unpicked budget unanswered.
    const row = h('div', 'mo-q__row mo-q__next');
    row.append(button('Continue', 'mo-q__btn mo-q__btn--primary', () => emit(el, 'minio:next')));
    el.append(row);
  } else if (!drawn) {
    el.replaceChildren(progress, title, controls);
  } else {
    el.replaceChildren(progress, art, title, controls);
  }
  // Once a question has an answer (including "I'm not sure", which stays here with the help open),
  // Next moves on. The ZIP question has its own Next, and the price screen its Continue.
  if (q.id !== 'zip' && q.id !== 'budget' && copy.kind !== 'text' && copy.kind !== 'multi' && q.value !== undefined) {
    const row = h('div', 'mo-q__row mo-q__next');
    row.append(button('Next', 'mo-q__btn mo-q__btn--primary', () => emit(el, 'minio:next')));
    el.append(row);
  }
  if (drawn) el.append(details);

  if (q.canGoBack) {
    el.append(button('Back', 'mo-q__back', () => emit(el, 'minio:back')));
  }
}
