// Client-facing copy for the recommendation card (spec 5.2, 5.3, 6). Plain English: clients
// have no construction knowledge. Fred reviews every string here.
import { KIT_ACCESS_FT, MODELS } from '../core/data';
import type {
  BaseKind, LeadTime, Location, Method, ModelId, NoteCode, ReasonCode, Recommendation,
  SideItem, ToCheckCode,
} from '../core/types';

// DRAFT for Fred: reworded because Your plan and the card no longer show a price (spec 6.5)
export const NO_ZIP_TEXT = 'Add your ZIP code to see what delivery looks like where you are.';

/** "The Sixteen". MODELS[model].name is the bare name ("Sixteen"). */
export function modelName(model: ModelId): string {
  return `The ${MODELS[model].name}`;
}

const METHOD_PHRASE: Record<Exclude<Method, 'talk'>, string> = {
  tiltTrailer: 'delivered on a tilt trailer',
  shedMule: 'delivered by truck and shed mule',
  crane: 'lifted in by crane',
  kit: 'brought in as a kit and built on the spot',
};

/** One sentence: the model, how it gets there, what the client needs to add (spec 6.1). */
export function headline(rec: Recommendation): string {
  if (rec.method === 'talk') return "Your yard needs a closer look. Let's work out the best way in together.";
  const needs: string[] = [];
  if (rec.base === 'gravel') needs.push('a gravel pad');
  if (rec.base === 'raised') needs.push('a raised base');
  needs.push('an outdoor outlet');
  if (rec.bathroom !== 'none') needs.push('a plumber for the bathroom');
  const list = needs.length === 1 ? needs[0]! : `${needs.slice(0, -1).join(', ')} and ${needs[needs.length - 1]}`;
  const onto = rec.base === 'existing' ? ' onto your existing base' : '';
  return `You can have a ${MODELS[rec.model].name} ${METHOD_PHRASE[rec.method]}${onto}. You'll need ${list}.`;
}

// ---- The verdict screen (spec 5.4). The only screen besides the opening one that shows a price. ----

// DRAFT for Fred
/** "Good news: The Sixteen works in your yard.", with the count of things to confirm, or the talk line. */
export function verdictHeadline(rec: Recommendation): string {
  if (rec.method === 'talk') return "Your yard needs a closer look. Let's talk it through.";
  const n = rec.toCheck.length;
  if (n === 0) return `Good news: ${modelName(rec.model)} works in your yard.`;
  return `Good news: ${modelName(rec.model)} can work in your yard, with ${n} ${n === 1 ? 'thing' : 'things'} to confirm.`;
}

// DRAFT for Fred
const BASE_CHECK: Record<BaseKind, string> = {
  existing: 'Your existing base works',
  ground: 'Level ground, no pad needed',
  gravel: 'Sits on a gravel pad',
  raised: 'Needs a raised base',
};

// DRAFT for Fred
/** The green checks: the fit, how it gets there (left out for talk), the base and the power. 3 or 4 items. */
export function verdictChecks(rec: Recommendation): string[] {
  const checks = ['Fits the space you drew'];
  if (rec.method !== 'talk') {
    const phrase = METHOD_PHRASE[rec.method];
    checks.push(phrase.charAt(0).toUpperCase() + phrase.slice(1));
  }
  checks.push(BASE_CHECK[rec.base], `${rec.amps}A power`);
  return checks;
}

// DRAFT for Fred
export const VERDICT_CONFIRM_TITLE = 'To confirm';
// DRAFT for Fred
export const VERDICT_SAVED_LINE = 'Your plan is in your inbox.';
// DRAFT for Fred
export const VERDICT_PLAN_SUMMARY = 'See your step-by-step plan';

export const REP_LIST_TITLE = "We'll check these with you on the call";
/** Under the rep list in Your plan, when Let's talk is the primary button (spec 6.5). */
export const TALK_FIRST_LINE = "Book a call and we'll go over these with you.";

const DELIVERY_PILL: Record<Method, string> = {
  tiltTrailer: 'tilt trailer',
  shedMule: 'truck + shed mule',
  crane: 'crane',
  kit: 'kit',
  talk: "let's talk",
};

const BASE_PILL: Record<BaseKind, string> = {
  gravel: 'gravel pad',
  existing: 'your existing base',
  raised: 'raised base, priced in person',
  ground: 'right on the ground', // DRAFT for Fred: new wording for a pod with no gravel pad
};

export function pillText(rec: Recommendation): { delivery: string; base: string } {
  return { delivery: DELIVERY_PILL[rec.method], base: BASE_PILL[rec.base] };
}

export function reasonText(code: ReasonCode): string {
  switch (code) {
    case 'truckNo':
      return "a truck can't drive right up to your spot, so a small mover (a shed mule) brings the pod in the last stretch";
    case 'pathNarrow':
      return 'the way to your spot is too narrow to roll the pod through, so it has to be lifted in';
    case 'overheadLow':
      return 'something over the way in (like a wire or a roof edge) is too low for the pod to pass under';
    case 'pathSteep':
      return "the way in has a steep slope or a staircase, and the pod can't be rolled over those";
    case 'pathTurn':
      return "there's a corner on the way in that's too tight to roll the pod around";
    case 'powerLines':
      return "there are power lines over your house or yard, so a crane can't lift the pod in, and it can't be rolled in either";
    case 'tooFar':
      return "your spot is too far from the street for a crane to reach, and the pod can't be rolled in";
    case 'noKitAccess':
      return `there's no way in at least ${KIT_ACCESS_FT} ft wide, so the pod can't be brought in whole or as a kit`;
    case 'existingBase':
      return 'you already have a base where the pod will go';
    case 'steepGround':
      return 'the ground at your spot is too steep for a gravel pad';
    case 'surfaceGround':
      // DRAFT for Fred: new wording for a pod with no gravel pad
      return 'your spot is flat grass or dirt';
  }
}

export function toCheckText(code: ToCheckCode): string {
  switch (code) {
    case 'budget': return 'Talk through budget and options, e.g. a smaller pod';
    case 'zip': return 'Your ZIP code';
    case 'truckAccess': return 'Whether a truck can drive up to the spot';
    case 'pathWidth': return 'How wide the narrowest point on the way in is';
    case 'turn': return 'Whether the pod can get around the corner on the way in';
    case 'removable': return 'Whether what makes the way in narrow or tight can come down and go back up';
    case 'overhead': return 'How high anything over the way in is (branches, wires, roof edges)';
    case 'pathGround': return 'Whether the way in has steps, steep parts or soft ground';
    case 'powerLines': return 'Whether power lines cross over between the street and the spot';
    case 'streetDistance': return 'How far the spot is from the street';
    case 'kitAccess': return 'Whether there is a way in wide enough for a kit';
    case 'existingBase': return 'What base is already where the pod will go';
    case 'groundFlat': return 'Whether the ground at the spot is flat enough';
    case 'surface': return 'What the flat ground at the spot is (grass, dirt or something else)';
    case 'when': return 'When the client wants the pod in place';
    case 'otherQuote': return 'Has another quote';
    case 'accessNotes': return 'Notes on the way in';
    case 'timing': return 'Timing: client wants it as soon as possible';
    case 'inside': return 'What the pod will have inside (not sure yet)';
    case 'panelDistance': return 'How far the electrical panel is from the spot';
    case 'panelRoute': return 'What the wiring route from the panel to the spot crosses';
    case 'baseSlab': return 'Whether your slab or patio is big enough and level';
    case 'baseGravel': return 'Whether your gravel pad is big enough and level';
    case 'baseDeck': return 'Whether your deck can hold the pod';
  }
}

/** `lead` is needed for the 'timing' note only. */
export function noteText(code: NoteCode, lead?: LeadTime): string {
  switch (code) {
    case 'softGround':
      return 'Soft ground can get marked by the delivery. Stop watering the area a week before.';
    case 'twelveHalfBathOnly':
      return 'The Twelve fits a half bath only.';
    // DRAFT for Fred
    case 'dryKitchenette':
      return "A kitchenette's sink needs plumbing, which means a building permit. A dry kitchenette (no sink) needs only an outlet, so it avoids both.";
    case 'kitUnloading':
      return "Unloading isn't included in shipping, so you or your contractor unload the kit. It also needs dry storage while it waits for assembly.";
    case 'clearance':
      return 'Leave about 3 ft clear around the pod for installation and service.';
    case 'timing': {
      if (lead === undefined) throw new Error("noteText: the 'timing' note needs the lead time");
      const weeks = lead.minWeeks === lead.maxWeeks ? `${lead.minWeeks}` : `${lead.minWeeks} to ${lead.maxWeeks}`;
      return `Our build time is about ${weeks} weeks after we receive payment. We'll talk through timing on the call.`;
    }
  }
}

export function formatMoney(n: number): string {
  if (!Number.isFinite(n)) throw new Error(`formatMoney: not a finite number: ${n}`);
  return `$${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

/** The prebuilt pod price, the pod line of the vendored Permit Guide engine (a test checks they match). */
export const STARTS_AT: Record<ModelId, number> = { twelve: 28450, sixteen: 33900, station: 61500 };

/**
 * The typical project price, from the Permit Guide's own pricing (vendor/permit-guide-pricing.js): 1 pod,
 * standard delivery (tilt trailer, R1; with permits the Station is assembled on site, R0), gravel pad, no extras, the
 * median over every ZIP3, rounded to the nearest $1k. permitted: the pod needs permits and we handle them.
 * diy: no permit package, null when the pod always needs permits (Fred, 2026-12-11).
 * tests/core/typical-price.test.ts recomputes these from the vendored engine, so a price change fails it.
 */
export const TYPICAL: Record<ModelId, { permitted: number; diy: number | null }> = {
  twelve: { permitted: 46000, diy: 39000 },
  sixteen: { permitted: 52000, diy: 46000 },
  station: { permitted: 107000, diy: 76000 },
};

function checkQty(qty: number): void {
  if (!Number.isInteger(qty) || qty < 1) throw new Error(`Pod count must be a whole number from 1: ${qty}`);
}

// DRAFT for Fred: the opening price screen (spec 5.1). The plural adds an "s" to the model name ("2 Stations").
/** "The Sixteen starts at $33,900." or "2 Sixteens start at $67,800." */
export function startsAtLine(model: ModelId, qty: number): string {
  checkQty(qty);
  const name = MODELS[model].name;
  return qty === 1
    ? `The ${name} starts at ${formatMoney(STARTS_AT[model])}.`
    : `${qty} ${name}s start at ${formatMoney(STARTS_AT[model] * qty)}.`;
}

// DRAFT for Fred: the opening price screen (spec 5.1), Fred's wording of 2026-12-11.
/** "Most Sixteen projects run around $60,000 if the pod needs permits and we handle them, or $46,000 if the
 *  permit package isn't purchased or needed." For several pods, both prices times the count. */
export function averageLine(model: ModelId, qty: number): string {
  checkQty(qty);
  const { permitted, diy } = TYPICAL[model];
  const p = formatMoney(permitted * qty);
  if (diy === null) {
    return qty === 1
      ? `Most ${MODELS[model].name} projects run around ${p}. It always needs permits, and we handle them.`
      : `For ${qty} pods, that is around ${p}, with permits handled by us.`;
  }
  const d = formatMoney(diy * qty);
  return qty === 1
    ? `Most ${MODELS[model].name} projects run around ${p} if the pod needs permits and we handle them, or ${d} if the permit package isn't purchased or needed.`
    : `For ${qty} pods, that is around ${p} with our permit package, or ${d} without it.`;
}

/** "$X – $Y", one figure when low = high, "+" suffix for "and up". For the rep and Airtable only. */
export function rangeText(low: number, high: number, andUp: boolean): string {
  const figures = low === high ? formatMoney(low) : `${formatMoney(low)} – ${formatMoney(high)}`;
  return andUp ? `${figures}+` : figures;
}

export function sideItemText(item: SideItem): string {
  switch (item.id) {
    case 'crane':
      if (item.from === null) throw new Error('Crane side item has no "from" figure');
      return `+ crane, from ${formatMoney(item.from)}`;
    case 'raisedBase':
      if (item.from === null) throw new Error('Raised base side item has no "from" figure');
      return `+ raised base, from ${formatMoney(item.from)}, priced in person`;
    case 'shippingQuoted':
      return '+ shipping, quoted separately';
  }
}

export function leadTimeText(t: LeadTime): string {
  const weeks = t.minWeeks === t.maxWeeks ? `${t.minWeeks} weeks` : `${t.minWeeks}–${t.maxWeeks} weeks`;
  return `Ready to ship about ${weeks} after we receive payment`;
}

export function coverageText(location: Location | null): string {
  if (location === null) return NO_ZIP_TEXT;
  return location.inCoverage
    ? 'Mini·O arranges local contractors in your area.'
    // DRAFT for Fred: reworded because the plan no longer shows prices
    : "We don't arrange contractors in your area yet. Your plan is a guide for your own contractor.";
}

const METHOD_CHANGE: Record<Method, string> = {
  tiltTrailer: 'tilt trailer delivery',
  shedMule: 'truck + shed mule delivery',
  crane: 'crane delivery',
  kit: 'a kit, assembled on site',
  talk: "a talk about the best way in",
};

const BASE_CHANGE: Record<BaseKind, string> = {
  gravel: 'a gravel pad',
  existing: 'your existing base',
  raised: 'a raised base',
  ground: 'the ground', // DRAFT for Fred: new wording for a pod with no gravel pad
};

// Used when a change goes back to the starting option and so has no reason code.
const METHOD_DEFAULT_WHY = "your answers don't rule out the simplest way in";
const BASE_DEFAULT_WHY = 'a gravel pad suits your ground';

export function describeChange(prev: Recommendation | null, next: Recommendation): { what: string; why: string } | null {
  if (prev === null) return null;
  const methodChanged = prev.method !== next.method;
  const baseChanged = prev.base !== next.base;
  if (!methodChanged && !baseChanged) return null;

  const what: string[] = [];
  const why: string[] = [];
  if (methodChanged) {
    what.push(METHOD_CHANGE[next.method]);
    why.push(next.methodReason ? reasonText(next.methodReason) : METHOD_DEFAULT_WHY);
  }
  if (baseChanged) {
    what.push(BASE_CHANGE[next.base]);
    why.push(next.baseReason ? reasonText(next.baseReason) : BASE_DEFAULT_WHY);
  }
  return { what: what.join(' and '), why: why.join(', and ') };
}
