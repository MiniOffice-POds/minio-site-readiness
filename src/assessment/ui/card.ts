// The recommendation card at the top of screen 2 (spec 5.2, 5.3, 6.4, 6.5). It shows no price and no
// buttons that leave the page: those live on Your plan. Built with createElement and textContent
// only, so no string is ever parsed as HTML.
import './card.css';
import { MODELS } from '../core/data';
import type { ModelId, Recommendation, Location, LeadTime } from '../core/types';
import {
  REP_LIST_TITLE, coverageText, headline, leadTimeText, modelName, noteText, pillText, toCheckText,
} from './copy';

export interface CardView {
  rec: Recommendation;
  lead: LeadTime;
  location: Location | null;
  change: { what: string; why: string } | null;
  /** Phone only: whether the details sheet is open. The app owns this; the toggle reports changes. */
  open: boolean;
}

const BODY_ID = 'mo-card-body';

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

function linkButton(label: string, onClick: () => void): HTMLButtonElement {
  const b = h('button', 'mo-linkbtn', label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function noteItem(el: HTMLElement, code: Recommendation['notes'][number], lead: LeadTime): HTMLElement {
  const li = h('li');
  li.append(h('span', undefined, noteText(code, lead)));
  if (code === 'clearance') {
    li.append(' ', linkButton('Adjust in the yard planner', () => emit(el, 'minio:edit-yard')));
  }
  if (code === 'twelveHalfBathOnly') {
    const to: ModelId = 'sixteen';
    li.append(' ', linkButton(`Switch to the ${MODELS[to].name}`, () => emit(el, 'minio:switch-model', to)));
  }
  return li;
}

export function renderCard(el: HTMLElement, view: CardView): void {
  const { rec, lead, location, change, open } = view;
  el.className = 'mo-card';
  el.dataset.open = open ? 'true' : 'false';

  const pills = pillText(rec);

  // Full card
  const body = h('div', 'mo-card__body');
  body.id = BODY_ID;

  const img = h('img', 'mo-card__photo');
  img.src = `assets/models/${rec.model}.jpg`;
  img.alt = modelName(rec.model);
  body.append(img);

  const changeText = change ? `Changed: ${change.what}. Why: ${change.why}` : null;
  if (changeText) body.append(h('p', 'mo-card__change', changeText));

  body.append(h('h2', 'mo-card__title', headline(rec)));

  const pillRow = h('div', 'mo-card__pills');
  pillRow.append(h('span', 'mo-pill', `Delivery: ${pills.delivery}`), h('span', 'mo-pill', `Base: ${pills.base}`));
  body.append(pillRow);

  if (rec.method !== 'talk') body.append(h('p', 'mo-card__lead', leadTimeText(lead)));

  body.append(h('p', 'mo-card__coverage', coverageText(location)));

  if (rec.notes.length > 0) {
    const notes = h('ul', 'mo-card__notes');
    for (const code of rec.notes) notes.append(noteItem(el, code, lead));
    body.append(notes);
  }

  if (rec.toCheck.length > 0) {
    const section = h('div', 'mo-card__tocheck');
    section.append(h('h3', undefined, REP_LIST_TITLE));
    const list = h('ul');
    for (const code of rec.toCheck) list.append(h('li', undefined, toCheckText(code)));
    section.append(list);
    body.append(section);
  }


  // Compact bar, shown instead of the card below 768 px (see card.css)
  const bar = h('div', 'mo-card__bar');
  const toggle = h('button', 'mo-card__toggle');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-controls', BODY_ID);
  toggle.append(
    h('span', 'mo-card__bar-model', `${modelName(rec.model)} · ${pills.delivery}`),
    h('span', 'mo-card__bar-more', open ? 'Hide details' : 'Show details'),
  );
  toggle.addEventListener('click', () => {
    const next = el.dataset.open !== 'true';
    el.dataset.open = String(next);
    toggle.setAttribute('aria-expanded', String(next));
    const more = toggle.querySelector('.mo-card__bar-more');
    if (more) more.textContent = next ? 'Hide details' : 'Show details';
    emit(el, 'minio:card-toggle', next);
  });
  if (changeText) bar.append(h('p', 'mo-card__bar-change', changeText));
  bar.append(toggle);

  el.replaceChildren(body, bar);
}
