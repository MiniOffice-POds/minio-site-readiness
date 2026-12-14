// The link from "Get my quote" to the Permit Guide (spec 13.3). It carries the Airtable record id and
// non-personal answers only: never a name, email or phone. A value the client gave as "not sure", or
// a question that was never asked, is left out so the Permit Guide asks it itself.
// The field names and values are written down in docs/handoff-fields.md.
import { MODELS } from './data';
import { lookupLocation } from './location';
import { visibleQuestions } from './questions';
import type { Answers, BaseKind, InsideItem, ModelId, QuestionId } from './types';

export const PERMIT_GUIDE_URL = 'https://minio-permit-guide.vercel.app/';

const MODEL_NAME: Record<ModelId, string> = { twelve: 'Twelve', sixteen: 'Sixteen', station: 'Station Pod' };

const EXTRA_NAME: Partial<Record<InsideItem, string>> = {
  half: '1/2 bath', shower: '3/4 bath', kitchenette: 'Kitchenette', dryKitchenette: 'Dry kitchenette',
};
const EXTRA_ORDER: InsideItem[] = ['half', 'shower', 'kitchenette', 'dryKitchenette'];

// The Permit Guide offers the 3/4 bath only on a pod over 120 sq ft (its app.js, prepExtras), and its
// prefill skips a box it hides. So the link never sends it for a smaller pod (the Twelve, 12 x 8 ft).
const offersThreeQuarterBath = (model: ModelId): boolean => MODELS[model].w * MODELS[model].d > 120;

export type YesNo = 'yes' | 'no';

/** What the assessment knows that the Permit Guide can use. The link and the price range both read this. */
export interface HandoffAnswers {
  model: ModelId; qty: number; zip: string | null; extras: string[];
  clearance: YesNo | null; turns: YesNo | null; power: YesNo | null; distance: YesNo | null;
  base: 'existing' | 'ground' | null;
}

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
  // A truck that can drive up to the spot has no tight turn on the way (the turn question is skipped then).
  if (a.truckAccess === 'yes') return 'no';
  if (!asked('turn')) return null;
  if (a.turn === 'none' || a.turn === 'roomy') return 'no';
  if (a.turn === 'tight' && asked('removable') && a.removable === 'no') return 'yes';
  return null;
}

// The Permit Guide takes a ZIP only as five digits. A US ZIP goes as its normalized five digits (no +4,
// no spaces). Anything else (a Canadian postal code) goes as typed, trimmed.
function handoffZip(raw: string | undefined): string | null {
  const typed = raw?.trim();
  if (!typed) return null;
  const location = lookupLocation(typed);
  return location?.country === 'US' ? location.input.slice(0, 5) : typed;
}

export function handoffAnswers(model: ModelId, qty: number, answers: Answers, base: BaseKind): HandoffAnswers {
  const visible = new Set(visibleQuestions(answers));
  const asked = (id: QuestionId): boolean => visible.has(id);
  let power: YesNo | null = null;
  if (asked('powerLines') && (answers.powerLines === 'yes' || answers.powerLines === 'no')) {
    power = answers.powerLines;
  }
  let distance: YesNo | null = null;
  if (asked('streetDistance')) {
    const d = answers.streetDistance;
    if (d === 'over150') distance = 'yes';
    else if (d === 'upTo100' || d === '100to150') distance = 'no';
  }
  return {
    model, qty,
    zip: handoffZip(answers.zip),
    extras: EXTRA_ORDER
      .filter((item) => answers.inside?.includes(item))
      .filter((item) => item !== 'shower' || offersThreeQuarterBath(model))
      .map((item) => EXTRA_NAME[item] as string),
    clearance: clearance(answers, asked),
    turns: turns(answers, asked),
    power, distance,
    base: base === 'existing' || base === 'ground' ? base : null,
  };
}

export function handoffUrl(base: string, recordId: string, h: HandoffAnswers): string {
  const url = new URL(base);
  const put = (key: string, value: string | null | undefined): void => {
    if (value) url.searchParams.set(key, value);
  };

  put('from', 'readiness');
  put('rid', recordId);
  put('model', MODEL_NAME[h.model]);
  put('qty', String(h.qty));
  put('zip', h.zip);
  put('extras', h.extras.join(','));
  put('clearance', h.clearance);
  put('turns', h.turns);
  put('power', h.power);
  put('distance', h.distance);
  put('base', h.base);
  return url.toString();
}
