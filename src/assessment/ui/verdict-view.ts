// The verdict screen (spec 5.4): the finish after the last question, in place of "Your plan". The
// headline, the client's yard with the pod, the green checks, what is left to confirm, the personal
// price range, the two buttons, and the step-by-step plan folded away below. Besides the opening price
// screen this is the only place a price shows. Built with createElement and textContent, except the
// yard drawing, which yardSvg builds from numbers only. Buttons dispatch bubbling events; the app
// decides what they do.
import './verdict-view.css';
import type { PriceSpan, VerdictRange } from '../core/verdict-range';
import type { LeadTime, Location, PlannerSnapshot, Recommendation } from '../core/types';
import {
  TALK_FIRST_LINE, VERDICT_CONFIRM_TITLE, VERDICT_PLAN_SUMMARY, VERDICT_SAVED_LINE,
  formatMoney, toCheckText, verdictChecks, verdictHeadline,
} from './copy';
import { leadBlock, planNotes, stepList, talkFirst } from './plan-view';
import { yardSvg } from './yard-drawing';

export interface VerdictView {
  rec: Recommendation;
  lead: LeadTime;
  location: Location | null;
  /** The planner snapshot, with the model the client ended up with. */
  snapshot: PlannerSnapshot;
  /** null when rec.method is 'talk': no price is shown then. */
  range: VerdictRange | null;
  /** The plan has been saved to a record, so the plan email has gone out. */
  saved: boolean;
}

// DRAFT for Fred. Here, not in copy.ts, so the server code that imports copy.ts never reaches the
// vendored pricing engine.
export const PRICES_LEAD = 'Your project would likely run';
export const PRICE_LABEL_PERMITTED = 'We handle permits';
export const PRICE_LABEL_DIY = 'You handle permits';
export const PRICES_NOTE = '"We handle permits" adds our permit package (plans, city submission and project management: $1,500 for an electrical permit, $11,920 for a building permit) and any work the permit requires. Your exact price comes in your full quote.';
export const PRICES_NO_ZIP = 'Add your ZIP for a closer number.';
export const PRICES_UNPRICED = "We'll confirm your price on a quick call.";

/** "about $39,000" when the span is one figure, else "$38,000 to $45,000". */
export function priceFigure(span: PriceSpan): string {
  return span.about !== null ? `about ${formatMoney(span.about)}` : `${formatMoney(span.low)} to ${formatMoney(span.high)}`;
}

/** The price block: the two prices side by side (one when the client cannot handle permits), or the call line. */
export function pricesBlock(range: VerdictRange): HTMLElement {
  const block = h('div', 'mo-verdict__range');
  if (range.kind === 'unpriced') {
    block.append(h('p', 'mo-verdict__range-lead', PRICES_UNPRICED));
    return block;
  }
  const box = (label: string, span: PriceSpan): HTMLElement => {
    const b = h('div', 'mo-verdict__price');
    b.append(h('span', 'mo-verdict__price-label', label), h('strong', 'mo-verdict__price-figure', priceFigure(span)));
    return b;
  };
  const boxes = h('div', 'mo-verdict__prices');
  boxes.append(box(PRICE_LABEL_PERMITTED, range.permitted));
  if (range.diy !== null) boxes.append(box(PRICE_LABEL_DIY, range.diy));
  const note = range.zipKnown ? PRICES_NOTE : `${PRICES_NOTE} ${PRICES_NO_ZIP}`;
  block.append(h('p', 'mo-verdict__range-lead', PRICES_LEAD), boxes, h('p', 'mo-verdict__range-note', note));
  return block;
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

/** Get my full quote and Let's talk, primary first: Let's talk leads with open items or a talk plan. */
function ctaButtons(el: HTMLElement, rec: Recommendation): HTMLButtonElement[] {
  // DRAFT for Fred: "Get my full quote". The 'design' cta keeps its name; only the label changed.
  const design = (className: string) => button('Get my full quote', className, () => emit(el, 'minio:cta', 'design'));
  const talk = (className: string) => button("Let's talk", className, () => emit(el, 'minio:cta', 'talk'));
  return talkFirst(rec)
    ? [talk('mo-btn mo-btn--primary'), design('mo-btn mo-btn--secondary')]
    : [design('mo-btn mo-btn--primary'), talk('mo-btn mo-btn--secondary')];
}

/** Dispatches `minio:cta` ('design' | 'talk') and `minio:back`. */
export function renderVerdict(el: HTMLElement, view: VerdictView): void {
  const { rec, lead, location, snapshot, range, saved } = view;
  if (rec.method === 'talk' && range !== null) throw new Error('renderVerdict: a talk plan shows no price range');
  if (rec.method !== 'talk' && range === null) throw new Error('renderVerdict: a price range is needed unless the plan is talk');
  el.className = 'mo-verdict';

  const yard = h('div', 'mo-verdict__yard');
  yard.innerHTML = yardSvg(snapshot); // numbers and our own fixed labels only, see yard-drawing.ts

  const checks = h('ul', 'mo-verdict__checks');
  // list-style: none drops the list role in Safari.
  checks.setAttribute('role', 'list');
  for (const check of verdictChecks(rec)) checks.append(h('li', undefined, check));

  const nodes: HTMLElement[] = [h('h2', 'mo-verdict__title', verdictHeadline(rec)), yard, checks];

  if (rec.toCheck.length > 0) {
    const confirm = h('div', 'mo-verdict__confirm');
    const list = h('ul');
    for (const code of rec.toCheck) list.append(h('li', undefined, toCheckText(code)));
    confirm.append(h('h3', undefined, VERDICT_CONFIRM_TITLE), list, h('p', 'mo-verdict__talk', TALK_FIRST_LINE));
    nodes.push(confirm);
  }

  if (range !== null) nodes.push(pricesBlock(range));
  if (saved) nodes.push(h('p', 'mo-verdict__saved', VERDICT_SAVED_LINE));

  const actions = h('div', 'mo-verdict__actions');
  actions.append(...ctaButtons(el, rec));
  nodes.push(actions, leadBlock(rec, lead, location));

  const plan = h('details', 'mo-verdict__plan');
  const inner = h('div', 'mo-plan');
  inner.append(...planNotes(rec, lead), stepList(rec, location));
  plan.append(h('summary', undefined, VERDICT_PLAN_SUMMARY), inner);
  nodes.push(plan, button('Back', 'mo-verdict__back', () => emit(el, 'minio:back')));

  el.replaceChildren(...nodes);
}
