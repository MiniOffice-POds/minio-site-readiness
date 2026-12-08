// "Your plan": the panel after the last question on screen 2 (spec 6). The headline, the numbered
// walk-through, the rep list, the lead time, the photo request and the buttons. It shows no price
// (spec 6.5). Built with createElement and textContent only. Buttons dispatch bubbling events; the
// app decides what they do.
import './plan-view.css';
import type { Answers, LeadTime, Location, Recommendation } from '../core/types';
import {
  PHOTO_ADVISOR_LINE, PHOTO_REQUEST, PHOTO_SEND_LABEL, PHOTO_SKIP_LABEL, PHOTO_TITLE, REP_LIST_TITLE,
  TALK_FIRST_LINE, coverageText, headline, leadTimeText, noteText, toCheckText,
} from './copy';
import { kitDrawing } from './drawings';
import { planSteps, type PlanStep } from './plan-copy';

export interface PlanView {
  rec: Recommendation;
  lead: LeadTime;
  location: Location | null;
  /** The client chose "Continue without saving" after a failed save: offer printing instead. */
  offerPrint: boolean;
  /** The photo section's saved choice, if the client has made one. */
  photos?: Answers['photos'];
}

/** Let's talk leads when there is something to check with the client, or the plan itself is a call (spec 6.5). */
export function talkFirst(rec: Recommendation): boolean {
  return rec.toCheck.length > 0 || rec.method === 'talk';
}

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

/** Get my quote and Let's talk, primary first (spec 6.4). The 'design' cta keeps its name; only the label changed. */
function ctaButtons(el: HTMLElement, rec: Recommendation): HTMLButtonElement[] {
  const design = (className: string) => button('Get my quote', className, () => emit(el, 'minio:cta', 'design'));
  const talk = (className: string) => button("Let's talk", className, () => emit(el, 'minio:cta', 'talk'));
  return talkFirst(rec)
    ? [talk('mo-btn mo-btn--primary'), design('mo-btn mo-btn--secondary')]
    : [design('mo-btn mo-btn--primary'), talk('mo-btn mo-btn--secondary')];
}

function stepItem(step: PlanStep): HTMLLIElement {
  const li = h('li', 'mo-plan__step');
  li.append(h('h3', undefined, step.title));
  for (const line of step.lines) li.append(h('p', undefined, line));
  if (step.explainer) {
    const ex = h('div', 'mo-plan__explainer');
    ex.append(h('h4', undefined, step.explainer.title));
    const art = h('div', 'mo-plan__art');
    art.innerHTML = kitDrawing(); // constant SVG from drawings.ts, never user input
    ex.append(art);
    const list = h('ol');
    for (const item of step.explainer.items) list.append(h('li', undefined, item));
    ex.append(list);
    li.append(ex);
  }
  if (step.link) {
    const a = h('a', undefined, step.link.label);
    a.href = step.link.href;
    a.target = '_blank';
    a.rel = 'noopener';
    const p = h('p', 'mo-plan__link');
    p.append(a);
    li.append(p);
  }
  return li;
}

function leadBlock(rec: Recommendation, lead: LeadTime, location: Location | null): HTMLElement {
  const wrap = h('div', 'mo-plan__lead-block');
  if (rec.method !== 'talk') wrap.append(h('p', 'mo-plan__lead', leadTimeText(lead)));
  wrap.append(h('p', 'mo-plan__coverage', coverageText(location)));
  return wrap;
}

/** Optional, above the buttons and not a pop-up. Skipping changes nothing (spec 6.6). DRAFT copy for Fred. */
function photoSection(el: HTMLElement, chosen: Answers['photos']): HTMLElement {
  const section = h('div', 'mo-plan__photos');
  section.append(h('h3', undefined, PHOTO_TITLE), h('p', undefined, PHOTO_REQUEST), h('p', undefined, PHOTO_ADVISOR_LINE));
  const row = h('div', 'mo-plan__photo-actions');
  const choice = (label: string, value: 'willSend' | 'skip'): HTMLButtonElement => {
    const b = button(label, 'mo-btn mo-btn--secondary', () => emit(el, 'minio:photos', value));
    b.dataset.photos = value;
    b.setAttribute('aria-pressed', String(chosen === value));
    return b;
  };
  row.append(choice(PHOTO_SEND_LABEL, 'willSend'), choice(PHOTO_SKIP_LABEL, 'skip'));
  section.append(row);
  return section;
}

/** Dispatches `minio:cta` ('design' | 'talk' | 'save'), `minio:photos` ('willSend' | 'skip'), `minio:print` and `minio:back`. */
export function renderPlan(el: HTMLElement, view: PlanView): void {
  const { rec, lead, location, offerPrint, photos } = view;
  el.className = 'mo-plan';

  const nodes: HTMLElement[] = [h('h2', 'mo-plan__title', headline(rec))];
  if (rec.notes.includes('twelveHalfBathOnly')) nodes.push(h('p', 'mo-plan__note', noteText('twelveHalfBathOnly')));
  if (rec.notes.includes('timing')) nodes.push(h('p', 'mo-plan__note', noteText('timing', lead)));

  const steps = h('ol', 'mo-plan__steps');
  // list-style: none drops the list role in Safari.
  steps.setAttribute('role', 'list');
  for (const step of planSteps(rec, location)) steps.append(stepItem(step));
  nodes.push(steps);

  if (rec.toCheck.length > 0) {
    const section = h('div', 'mo-plan__replist');
    section.append(h('h3', undefined, REP_LIST_TITLE));
    const list = h('ul');
    for (const code of rec.toCheck) list.append(h('li', undefined, toCheckText(code)));
    section.append(list);
    if (talkFirst(rec)) section.append(h('p', 'mo-plan__talk', TALK_FIRST_LINE));
    nodes.push(section);
  }

  nodes.push(leadBlock(rec, lead, location), photoSection(el, photos));

  const actions = h('div', 'mo-plan__actions');
  actions.append(...ctaButtons(el, rec));
  const more = h('div', 'mo-plan__actions');
  more.append(button('Save my plan', 'mo-btn mo-btn--secondary', () => emit(el, 'minio:cta', 'save')));
  if (offerPrint) more.append(button('Print / save as PDF', 'mo-btn mo-btn--secondary', () => emit(el, 'minio:print')));
  nodes.push(actions, more, button('Back', 'mo-plan__back', () => emit(el, 'minio:back')));

  el.replaceChildren(...nodes);
}
