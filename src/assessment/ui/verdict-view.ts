// The verdict screen (spec 5.4): the finish after the last question, in place of "Your plan". The
// headline, the client's yard with the pod, the green checks, what is left to confirm, the personal
// price range, the two buttons, and the step-by-step plan folded away below. Besides the opening price
// screen this is the only place a price shows. Built with createElement and textContent, except the
// yard drawing, which yardSvg builds from numbers only. Buttons dispatch bubbling events; the app
// decides what they do.
import './verdict-view.css';
import type { VerdictRange } from '../core/verdict-range';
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
/** "Your project would likely run $44,000 to $52,000.", "about $84,000" when the ends meet, or the call line. */
export function rangeSentence(range: VerdictRange): string {
  if (range.kind === 'unpriced') return "We'll confirm your price on a quick call.";
  const figures = range.low === range.high
    ? `about ${formatMoney(range.low)}`
    : `${formatMoney(range.low)} to ${formatMoney(range.high)}`;
  const sentence = `Your project would likely run ${figures}.`;
  return range.zipKnown ? sentence : `${sentence} Add your ZIP for a closer number.`;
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

  if (range !== null) nodes.push(h('p', 'mo-verdict__range', rangeSentence(range)));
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
