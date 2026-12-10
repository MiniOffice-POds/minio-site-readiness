// The step-by-step plan (spec 6), shown on the verdict screen inside "See your step-by-step plan"
// (spec 5.4): the notes, the numbered walk-through and the lead time block. It shows no price
// (spec 5.4). Built with createElement and textContent only.
import './plan-view.css';
import type { LeadTime, Location, Recommendation } from '../core/types';
import { coverageText, leadTimeText, noteText } from './copy';
import { kitDrawing } from './drawings';
import { planSteps, type PlanStep } from './plan-copy';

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

/** The lead time (left out for talk) and the coverage line. */
export function leadBlock(rec: Recommendation, lead: LeadTime, location: Location | null): HTMLElement {
  const wrap = h('div', 'mo-plan__lead-block');
  if (rec.method !== 'talk') wrap.append(h('p', 'mo-plan__lead', leadTimeText(lead)));
  wrap.append(h('p', 'mo-plan__coverage', coverageText(location)));
  return wrap;
}

/** The Twelve-with-shower and timing notes, when they apply. */
export function planNotes(rec: Recommendation, lead: LeadTime): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  if (rec.notes.includes('twelveHalfBathOnly')) nodes.push(h('p', 'mo-plan__note', noteText('twelveHalfBathOnly')));
  if (rec.notes.includes('timing')) nodes.push(h('p', 'mo-plan__note', noteText('timing', lead)));
  return nodes;
}

/** The numbered walk-through, one item per step. */
export function stepList(rec: Recommendation, location: Location | null): HTMLOListElement {
  const steps = h('ol', 'mo-plan__steps');
  // list-style: none drops the list role in Safari.
  steps.setAttribute('role', 'list');
  for (const step of planSteps(rec, location)) steps.append(stepItem(step));
  return steps;
}
