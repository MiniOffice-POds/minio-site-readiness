// The link from "Get my quote" to the Permit Guide (spec 13.3). It carries the Airtable record id and
// non-personal answers only: never a name, email or phone. A value the client gave as "not sure", or
// a question that was never asked, is left out so the Permit Guide asks it itself.
// The field names and values are written down in docs/handoff-fields.md.
import { visibleQuestions } from './questions';
import type { Answers, InsideItem, ModelId, QuestionId } from './types';

export const PERMIT_GUIDE_URL = 'https://minio-permit-guide.vercel.app/';

const MODEL_NAME: Record<ModelId, string> = { twelve: 'Twelve', sixteen: 'Sixteen', station: 'Station Pod' };

const EXTRA_NAME: Partial<Record<InsideItem, string>> = {
  half: '1/2 bath', shower: '3/4 bath', kitchenette: 'Kitchenette',
};
const EXTRA_ORDER: InsideItem[] = ['half', 'shower', 'kitchenette'];

type YesNo = 'yes' | 'no';

function clearance(a: Answers, asked: (id: QuestionId) => boolean): YesNo | null {
  if (a.truckAccess === 'yes') return 'yes';
  const overhead = asked('overhead') ? a.overhead : undefined;
  const width = asked('pathWidth') ? a.pathWidth : undefined;
  const removable = asked('removable') ? a.removable : undefined;
  if (overhead === 'other') return 'no';
  if (width === 'narrow' && removable === 'no') return 'no';
  const wayThrough = width === 'wide' || (width === 'narrow' && (removable === 'fence' || removable === 'other'));
  if (wayThrough && overhead === 'clear') return 'yes';
  return null;
}

function turns(a: Answers, asked: (id: QuestionId) => boolean): YesNo | null {
  if (!asked('turn')) return null;
  if (a.turn === 'none' || a.turn === 'roomy') return 'no';
  if (a.turn === 'tight' && asked('removable') && a.removable === 'no') return 'yes';
  return null;
}

export function handoffUrl(base: string, recordId: string, model: ModelId, answers: Answers): string {
  const url = new URL(base);
  const visible = new Set(visibleQuestions(answers));
  const asked = (id: QuestionId): boolean => visible.has(id);
  const put = (key: string, value: string | null | undefined): void => {
    if (value) url.searchParams.set(key, value);
  };

  put('from', 'readiness');
  put('rid', recordId);
  put('model', MODEL_NAME[model]);
  put('zip', answers.zip?.trim());
  put('extras', EXTRA_ORDER
    .filter((item) => answers.inside?.includes(item))
    .map((item) => EXTRA_NAME[item])
    .join(','));
  put('clearance', clearance(answers, asked));
  put('turns', turns(answers, asked));
  if (asked('powerLines') && (answers.powerLines === 'yes' || answers.powerLines === 'no')) {
    put('power', answers.powerLines);
  }
  if (asked('streetDistance')) {
    const d = answers.streetDistance;
    if (d === 'over150') put('distance', 'yes');
    else if (d === 'upTo100' || d === '100to150') put('distance', 'no');
  }
  return url.toString();
}
