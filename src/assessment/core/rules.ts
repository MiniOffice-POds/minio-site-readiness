import { MODELS } from './data';
import { isCraneRuledOut, isMuleRuledOut, isRemoved, visibleQuestions } from './questions';
import type {
  Answers, BaseKind, Method, ModelId, NoteCode, PlannerSnapshot, ReasonCode, Recommendation, ToCheckCode, YardObject,
} from './types';

/** The notch of an L-shaped lot as a box, in the same centre and size form as a yard object. */
function notchBox(snapshot: PlannerSnapshot): YardObject | null {
  const lot = snapshot.lot;
  if (lot.shape !== 'L') return null;
  const x = lot.notchCorner === 'tl' || lot.notchCorner === 'bl' ? lot.notchW / 2 : snapshot.yardW - lot.notchW / 2;
  const y = lot.notchCorner === 'tl' || lot.notchCorner === 'tr' ? lot.notchD / 2 : snapshot.yardD - lot.notchD / 2;
  return { type: 'notch', x, y, w: lot.notchW, h: lot.notchD };
}

/**
 * Smallest gap in feet between the pod's rectangle and any object's bounding box or the lot's edges.
 * For an L-shaped lot the notch counts like an object, so its edges are measured too.
 * 0 when the pod overlaps an object or the notch, or sits past the yard edge. Uses the snapshot's model;
 * `recommend` passes the effective model (override or snapshot) in.
 */
export function minClearance(snapshot: PlannerSnapshot): number {
  const dims = MODELS[snapshot.model];
  const w = snapshot.rotation === 90 ? dims.d : dims.w;
  const h = snapshot.rotation === 90 ? dims.w : dims.d;
  let gap = Math.min(
    snapshot.podX - w / 2,
    snapshot.yardW - (snapshot.podX + w / 2),
    snapshot.podY - h / 2,
    snapshot.yardD - (snapshot.podY + h / 2),
  );
  const notch = notchBox(snapshot);
  for (const o of notch ? [...snapshot.objects, notch] : snapshot.objects) {
    const dx = Math.max(0, Math.abs(snapshot.podX - o.x) - (w + o.w) / 2);
    const dy = Math.max(0, Math.abs(snapshot.podY - o.y) - (h + o.h) / 2);
    gap = Math.min(gap, Math.hypot(dx, dy));
  }
  return Math.max(0, gap);
}

function methodFor(answers: Answers): Pick<Recommendation, 'method' | 'craneFrom' | 'methodReason'> {
  if (!isMuleRuledOut(answers)) {
    return answers.truckAccess === 'no'
      ? { method: 'shedMule', craneFrom: null, methodReason: 'truckNo' }
      : { method: 'tiltTrailer', craneFrom: null, methodReason: null };
  }
  // A narrow point or tight turn only counts as a cause when it cannot be taken out.
  const removed = isRemoved(answers);
  const pathCause: ReasonCode = answers.pathWidth === 'narrow' && !removed ? 'pathNarrow'
    : answers.turn === 'tight' && !removed ? 'pathTurn'
    : answers.overhead === 'other' ? 'overheadLow' : 'pathSteep';
  if (!isCraneRuledOut(answers)) {
    return { method: 'crane', craneFrom: answers.streetDistance === '100to150' ? 4000 : 3000, methodReason: pathCause };
  }
  if (answers.kitAccess === 'no') return { method: 'talk', craneFrom: null, methodReason: 'noKitAccess' };
  return { method: 'kit', craneFrom: null, methodReason: answers.powerLines === 'yes' ? 'powerLines' : 'tooFar' };
}

function baseFor(answers: Answers): { base: BaseKind; baseReason: ReasonCode | null; code: ToCheckCode | null } {
  switch (answers.existingBase) {
    case 'slab': return { base: 'existing', baseReason: 'existingBase', code: 'baseSlab' };
    case 'gravel': return { base: 'existing', baseReason: 'existingBase', code: 'baseGravel' };
    case 'deck': return { base: 'existing', baseReason: 'existingBase', code: 'baseDeck' };
    default:
      // groundFlat is only asked (and so only counts) when there is no existing base, and
      // surface only when that ground is also flat.
      if (answers.existingBase === 'none' && answers.groundFlat === 'steep') {
        return { base: 'raised', baseReason: 'steepGround', code: null };
      }
      if (answers.existingBase === 'none' && answers.groundFlat === 'flat'
        && (answers.surface === 'grass' || answers.surface === 'dirt')) {
        return { base: 'ground', baseReason: 'surfaceGround', code: null };
      }
      return { base: 'gravel', baseReason: null, code: null };
  }
}

export function recommend(snapshot: PlannerSnapshot, answers: Answers, modelOverride?: ModelId): Recommendation {
  const model = modelOverride ?? snapshot.model;
  const visible = visibleQuestions(answers);
  const { method, craneFrom, methodReason } = methodFor(answers);
  const { base, baseReason, code } = baseFor(answers);

  const inside = answers.inside ?? [];
  if (inside.includes('half') && inside.includes('shower')) {
    throw new Error('recommend: "inside" has both a half bath and a bath with a shower');
  }
  if (inside.includes('kitchenette') && inside.includes('dryKitchenette')) {
    throw new Error('recommend: "inside" has both a kitchenette with a sink and a dry kitchenette');
  }
  const bathroom = inside.includes('shower') ? 'shower' : inside.includes('half') ? 'half' : 'none';
  const kitchenette = inside.includes('kitchenette');
  // No sink, so no plumbing: it does not raise the power or call for a plumber (Fred, 2026-12-14).
  const dryKitchenette = inside.includes('dryKitchenette');
  // A 30A hookup that turns out too small is the costlier mistake, so "not sure" counts as 50A.
  const amps = bathroom !== 'none' || kitchenette || inside.includes('unsure') ? 50 : 30;
  // Only when the question is still asked: a stale fence answer must not survive a change to a wide path.
  const takeDown = method === 'shedMule' && visible.includes('removable')
    && (answers.removable === 'fence' || answers.removable === 'other') ? answers.removable : null;
  const ramps = method === 'shedMule' && answers.pathGround === 'shortSteps';
  const hardSurface = answers.panelRoute === 'hard' || answers.panelRoute === 'both';

  // "Not sure yet" on the budget is not something to check; only a stretch or an over-budget answer is.
  // when and otherQuote have their own rep lines below. accessNotes is free text, so it is never
  // compared with 'unsure': a client can type that word.
  const toCheck: ToCheckCode[] = visible.filter((id) => {
    switch (id) {
      case 'budget': return answers.budget === 'stretch' || answers.budget === 'over';
      case 'when': case 'otherQuote': case 'accessNotes': return false;
      case 'inside': return inside.includes('unsure'); // an array is never === 'unsure'
      default: return answers[id] === 'unsure';
    }
  });
  if (code) toCheck.push(code);
  if (answers.when === 'asap') toCheck.push('timing');
  if (answers.otherQuote === 'yes') toCheck.push('otherQuote');

  const notes: NoteCode[] = [];
  if (visible.includes('pathGround') && answers.pathGround === 'soft') notes.push('softGround');
  if (model === 'twelve' && bathroom === 'shower') notes.push('twelveHalfBathOnly');
  // The kitchenette's sink is the only plumbing: the dry kitchenette avoids it and the building permit it brings.
  if (kitchenette && bathroom === 'none') notes.push('dryKitchenette');
  if (method === 'kit') notes.push('kitUnloading');
  if (minClearance({ ...snapshot, model }) < 3) notes.push('clearance');
  if (answers.when === 'asap') notes.push('timing');

  return {
    model, method, craneFrom, base, methodReason, baseReason, bathroom, kitchenette, dryKitchenette, amps, door: 'standard',
    ramps, takeDown, hardSurface, toCheck, notes,
  };
}
