// The plan as plain text and as a print-only block (spec 7). The same strings feed the Airtable
// "readable" fields, so what the client prints matches what sales sees. The printed summary shows no
// price (spec 6.5), but buildReadable still returns the cost notes: they are for the rep in Airtable
// and are never shown to the client. Built with createElement and textContent only.
import type { SubmissionPayload } from '../../server/airtable-fields';
import { PRICE_SCREEN_EXTRAS, visibleQuestions } from '../core/questions';
import type { Answers, CostLine, CostSummary, LeadTime, Location, QuestionId, Recommendation } from '../core/types';
import {
  REP_LIST_TITLE, coverageText, headline, leadTimeText, noteText, pillText, rangeText, sideItemText, toCheckText,
} from './copy';
import { planSteps } from './plan-copy';
import { questionCopy } from './questions-copy';

/** Free text as the client typed it, trimmed, with every run of whitespace turned into one space. '' means nothing typed. */
function tidy(text: string | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

export interface PrintView {
  rec: Recommendation;
  cost: CostSummary;
  lead: LeadTime;
  location: Location | null;
  answers: Answers;
}

export const LINE_LABEL: Record<CostLine['id'], string> = {
  shipping: 'Shipping',
  install: 'Installation',
  base: 'Base',
  power: 'Power',
  plumbing: 'Water and sewer',
  ramps: 'Ramps for the steps',
};

function lineText(line: CostLine): string {
  return `${LINE_LABEL[line.id]}: ${rangeText(line.low, line.high, line.andUp)}${line.reference ? ' (reference)' : ''}`;
}

const PHOTO_ANSWER_TEXT: Record<NonNullable<Answers['photos']>, string> = {
  willSend: 'will send some', skip: 'skipped',
};

/** One "Question title: answer label" line for each answered question that is on screen. */
function answerLines(answers: Answers, rec: Recommendation): string[] {
  const lines: string[] = [];
  // when and otherQuote are on the budget's screen, so they follow it.
  const ids = visibleQuestions(answers).flatMap((id): QuestionId[] => (id === 'budget' ? [id, ...PRICE_SCREEN_EXTRAS] : [id]));
  for (const id of ids) {
    const value = answers[id];
    if (value === undefined) continue;
    const copy = questionCopy(id, rec.model);
    const isText = id === 'zip' || copy.kind === 'text';
    const typed = copy.kind === 'text' ? tidy(String(value)) : '';
    if (copy.kind === 'text' && typed === '') continue; // skipped, or only spaces
    const labelOf = (v: string): string => {
      const label = copy.options.find((o) => o.value === v)?.label;
      if (label === undefined) throw new Error(`No answer label for ${id} = ${v}`);
      return label;
    };
    const answer = Array.isArray(value) ? value.map(labelOf).join(', ') : copy.kind === 'text' ? typed : isText ? value : labelOf(value);
    lines.push(`${copy.title}: ${answer}`);
  }
  return lines;
}

/** The rep list: the checks, then the client's access note when they typed one (spec 5.2). */
function repLines(answers: Answers, rec: Recommendation): string[] {
  const lines = rec.toCheck.map(toCheckText);
  const access = tidy(answers.accessNotes);
  // Only while the question is still asked: a stale note must not survive a change to truckAccess 'yes'.
  if (access && visibleQuestions(answers).includes('accessNotes')) lines.push(`Access note: "${access}"`);
  return lines;
}

export function buildReadable(view: PrintView): SubmissionPayload['readable'] {
  const { rec, cost, lead, answers } = view;
  const pills = pillText(rec);
  const notes: string[] = [];
  if (cost.mode === 'range') {
    notes.push(...cost.side.map(sideItemText));
    notes.push(...cost.lines.filter((l) => l.reference).map(lineText));
  }
  // The photo request is not a question, so it is added after them. It is for the rep only: the client's printout leaves it out.
  const answerList = answerLines(answers, rec);
  if (answers.photos !== undefined) answerList.push(`Photos or video: ${PHOTO_ANSWER_TEXT[answers.photos]}`);
  return {
    answers: answerList.join('\n'),
    toCheck: repLines(answers, rec).join('\n'),
    costNotes: notes.join('\n'),
    method: pills.delivery,
    base: pills.base,
    leadTime: leadTimeText(lead),
  };
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, content?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  return node;
}

function list(items: string[]): HTMLUListElement {
  const ul = h('ul');
  for (const item of items) ul.append(h('li', item));
  return ul;
}

export function renderPrintSummary(el: HTMLElement, view: PrintView): void {
  const { rec, lead, location, answers } = view;
  const pills = pillText(rec);
  const nodes: HTMLElement[] = [
    h('h1', 'Your Mini·O plan'),
    h('h2', headline(rec)),
    h('p', `Delivery: ${pills.delivery}. Base: ${pills.base}.`),
  ];
  // The walk-through: each step's title, then its lines.
  const steps = h('ol');
  for (const step of planSteps(rec, location)) {
    const li = h('li', step.title);
    li.append(list(step.lines));
    steps.append(li);
  }
  nodes.push(steps);
  if (rec.method !== 'talk') nodes.push(h('p', leadTimeText(lead)));
  nodes.push(h('p', coverageText(location)));
  if (rec.notes.length > 0) nodes.push(list(rec.notes.map((code) => noteText(code, lead))));
  const rep = repLines(answers, rec);
  if (rep.length > 0) nodes.push(h('h3', REP_LIST_TITLE), list(rep));
  const lines = answerLines(answers, rec);
  if (lines.length > 0) nodes.push(h('h3', 'Your answers'), list(lines));
  el.replaceChildren(...nodes);
}
