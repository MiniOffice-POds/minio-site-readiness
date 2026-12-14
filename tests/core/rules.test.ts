import { describe, it, expect } from 'vitest';
import { recommend, minClearance } from '../../src/assessment/core/rules';
import { planSteps } from '../../src/assessment/ui/plan-copy';
import type { InsideItem, PlannerSnapshot } from '../../src/assessment/core/types';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1, objects: [],
};

describe('recommend', () => {
  it('starting card is tilt trailer and gravel', () => {
    expect(recommend(snapshot, {})).toEqual({
      model: 'sixteen', method: 'tiltTrailer', craneFrom: null, base: 'gravel',
      methodReason: null, baseReason: null, bathroom: 'none', kitchenette: false, dryKitchenette: false, amps: 30, door: 'standard',
      ramps: false, takeDown: null, hardSurface: false, toCheck: [], notes: [],
    });
  });
  it('truck no -> shed mule', () => {
    const r = recommend(snapshot, { truckAccess: 'no' });
    expect(r.method).toBe('shedMule');
    expect(r.methodReason).toBe('truckNo');
  });
  it('truck unsure stays tilt trailer and adds a check', () => {
    const r = recommend(snapshot, { truckAccess: 'unsure' });
    expect(r.method).toBe('tiltTrailer');
    expect(r.toCheck).toEqual(['truckAccess']);
  });
  it('narrow path -> crane from 3000', () => {
    const r = recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow' });
    expect(r.method).toBe('crane');
    expect(r.craneFrom).toBe(3000);
    expect(r.methodReason).toBe('pathNarrow');
  });
  it('crane far tier', () => {
    expect(recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow', streetDistance: '100to150' }).craneFrom).toBe(4000);
  });
  it('crane reason is the first path cause in order', () => {
    expect(recommend(snapshot, { truckAccess: 'no', overhead: 'other', pathGround: 'steep' }).methodReason).toBe('overheadLow');
    expect(recommend(snapshot, { truckAccess: 'no', pathGround: 'steep' }).methodReason).toBe('pathSteep');
  });
  it('power lines -> kit', () => {
    const r = recommend(snapshot, { truckAccess: 'no', overhead: 'other', powerLines: 'yes' });
    expect(r.method).toBe('kit');
    expect(r.craneFrom).toBeNull();
    expect(r.methodReason).toBe('powerLines');
    expect(r.notes).toContain('kitUnloading');
  });
  it('too far -> kit with tooFar reason', () => {
    const r = recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow', powerLines: 'no', streetDistance: 'over150' });
    expect(r.method).toBe('kit');
    expect(r.methodReason).toBe('tooFar');
  });
  it('no kit access -> talk', () => {
    const r = recommend(snapshot, { truckAccess: 'no', overhead: 'other', powerLines: 'yes', kitAccess: 'no' });
    expect(r.method).toBe('talk');
    expect(r.methodReason).toBe('noKitAccess');
  });
  it('stale answers are ignored', () => {
    const r = recommend(snapshot, { truckAccess: 'yes', pathWidth: 'narrow', powerLines: 'yes' });
    expect(r.method).toBe('tiltTrailer');
    expect(r.toCheck).toEqual([]);
  });
  it('branches that can be trimmed do not escalate', () => {
    expect(recommend(snapshot, { truckAccess: 'no', overhead: 'branches' }).method).toBe('shedMule');
  });
  it('a stretch or over-budget answer adds the budget check, first in the list', () => {
    expect(recommend(snapshot, { budget: 'stretch' }).toCheck).toEqual(['budget']);
    expect(recommend(snapshot, { budget: 'over' }).toCheck).toContain('budget');
    expect(recommend(snapshot, { budget: 'over', inside: ['unsure'] }).toCheck).toEqual(['budget', 'inside']);
  });
  it('a yes or a "not sure yet" budget answer does not add the budget check', () => {
    expect(recommend(snapshot, { budget: 'yes' }).toCheck).not.toContain('budget');
    expect(recommend(snapshot, { budget: 'unsure' }).toCheck).not.toContain('budget');
    expect(recommend(snapshot, { budget: 'unsure' }).toCheck).toEqual([]);
  });
  it('unsure on hidden questions is ignored', () => {
    expect(recommend(snapshot, { truckAccess: 'yes', pathWidth: 'unsure' }).toCheck).toEqual([]);
  });
  it('toCheck lists unsure visible answers in question order, then the base code', () => {
    const r = recommend(snapshot, { inside: ['unsure'], existingBase: 'slab', truckAccess: 'unsure' });
    expect(r.toCheck).toEqual(['inside', 'truckAccess', 'baseSlab']);
    expect(r.bathroom).toBe('none');
    expect(r.door).toBe('standard');
    const r2 = recommend(snapshot, { panelRoute: 'unsure', existingBase: 'slab' });
    expect(r2.toCheck).toEqual(['panelRoute', 'baseSlab']);
  });
  it('existing slab', () => {
    const r = recommend(snapshot, { existingBase: 'slab', groundFlat: 'steep' });
    expect(r.base).toBe('existing');
    expect(r.baseReason).toBe('existingBase');
    expect(r.toCheck).toEqual(['baseSlab']);
  });
  it('existing gravel and deck codes', () => {
    expect(recommend(snapshot, { existingBase: 'gravel' }).toCheck).toEqual(['baseGravel']);
    expect(recommend(snapshot, { existingBase: 'deck' }).toCheck).toEqual(['baseDeck']);
  });
  it('steep ground -> raised base', () => {
    const r = recommend(snapshot, { existingBase: 'none', groundFlat: 'steep' });
    expect(r.base).toBe('raised');
    expect(r.baseReason).toBe('steepGround');
  });
  it('grass or dirt on flat ground needs no gravel pad', () => {
    for (const surface of ['grass', 'dirt'] as const) {
      const r = recommend(snapshot, { existingBase: 'none', groundFlat: 'flat', surface });
      expect(r.base, surface).toBe('ground');
      expect(r.baseReason, surface).toBe('surfaceGround');
      expect(r.toCheck, surface).toEqual([]);
    }
  });
  it('another surface or not sure keeps the gravel pad, and not sure goes on the rep list', () => {
    const other = recommend(snapshot, { existingBase: 'none', groundFlat: 'flat', surface: 'other' });
    expect(other.base).toBe('gravel');
    expect(other.toCheck).toEqual([]);
    const unsure = recommend(snapshot, { existingBase: 'none', groundFlat: 'flat', surface: 'unsure' });
    expect(unsure.base).toBe('gravel');
    expect(unsure.toCheck).toEqual(['surface']);
  });
  it('steep ground is raised whatever the surface says', () => {
    for (const surface of ['grass', 'dirt', 'other', 'unsure'] as const) {
      expect(recommend(snapshot, { existingBase: 'none', groundFlat: 'steep', surface }).base, surface).toBe('raised');
    }
  });
  it('a stale surface answer is ignored when the ground is not flat or there is a base', () => {
    expect(recommend(snapshot, { existingBase: 'none', groundFlat: 'unsure', surface: 'grass' }).base).toBe('gravel');
    expect(recommend(snapshot, { existingBase: 'slab', groundFlat: 'flat', surface: 'grass' }).base).toBe('existing');
    expect(recommend(snapshot, { existingBase: 'none', groundFlat: 'unsure', surface: 'unsure' }).toCheck).toEqual(['groundFlat']);
  });
  it('steep ground is ignored when the base question says unsure', () => {
    expect(recommend(snapshot, { existingBase: 'unsure', groundFlat: 'steep' }).base).toBe('gravel');
  });
  it('twelve with shower note', () => {
    const twelve = { ...snapshot, model: 'twelve' as const };
    expect(recommend(twelve, { inside: ['shower'] }).notes).toContain('twelveHalfBathOnly');
    const r = recommend(twelve, { inside: ['shower'] }, 'sixteen');
    expect(r.notes).not.toContain('twelveHalfBathOnly');
    expect(r.model).toBe('sixteen');
  });
  it('soft ground note only when path questions are visible', () => {
    expect(recommend(snapshot, { truckAccess: 'no', pathGround: 'soft' }).notes).toEqual(['softGround']);
    expect(recommend(snapshot, { truckAccess: 'yes', pathGround: 'soft' }).notes).toEqual([]);
  });
  it('notes come in the documented order', () => {
    const twelve = { ...snapshot, model: 'twelve' as const, objects: [{ type: 'shed', x: 29, y: 15, w: 2, h: 2 }] };
    const r = recommend(twelve, { truckAccess: 'no', overhead: 'other', powerLines: 'yes', pathGround: 'soft', inside: ['shower'] });
    expect(r.notes).toEqual(['softGround', 'twelveHalfBathOnly', 'kitUnloading', 'clearance']);
  });
  it('removable fence keeps the shed mule and names it', () => {
    const r = recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow', removable: 'fence' });
    expect(r.method).toBe('shedMule');
    expect(r.takeDown).toBe('fence');
  });
  it('removable other keeps the shed mule and names it', () => {
    const r = recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow', removable: 'other' });
    expect(r.method).toBe('shedMule');
    expect(r.takeDown).toBe('other');
  });
  it('a stale removable answer is ignored once nothing is narrow or tight', () => {
    const r = recommend(snapshot, { truckAccess: 'no', pathWidth: 'wide', removable: 'fence' });
    expect(r.method).toBe('shedMule');
    expect(r.takeDown).toBeNull();
  });
  it('tight turn that cannot come down -> crane, reason pathTurn', () => {
    const r = recommend(snapshot, { truckAccess: 'no', turn: 'tight', removable: 'no' });
    expect(r.method).toBe('crane');
    expect(r.methodReason).toBe('pathTurn');
    expect(r.takeDown).toBeNull();
  });
  it('narrow beats turn as the reason', () => {
    expect(recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow', turn: 'tight' }).methodReason).toBe('pathNarrow');
  });
  it('removable unsure keeps the crane and goes on the rep list', () => {
    const r = recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow', removable: 'unsure' });
    expect(r.method).toBe('crane');
    expect(r.toCheck).toContain('removable');
  });
  it('short steps keep the mule and add ramps', () => {
    const r = recommend(snapshot, { truckAccess: 'no', pathGround: 'shortSteps' });
    expect(r.method).toBe('shedMule');
    expect(r.ramps).toBe(true);
  });
  it('ramps and take-down only apply to the shed mule', () => {
    const crane = recommend(snapshot, { truckAccess: 'no', overhead: 'other', pathGround: 'shortSteps', pathWidth: 'narrow', removable: 'fence' });
    expect(crane.method).toBe('crane');
    expect(crane.ramps).toBe(false);
    expect(crane.takeDown).toBeNull();
  });
  it('Review Focus 1: switching the truck answer to yes clears hidden effects', () => {
    const r = recommend(snapshot, { truckAccess: 'yes', pathWidth: 'narrow', removable: 'fence', pathGround: 'shortSteps' });
    expect(r).toMatchObject({ method: 'tiltTrailer', ramps: false, takeDown: null, methodReason: null });
  });
  it('hard surface between panel and spot', () => {
    expect(recommend(snapshot, { panelRoute: 'hard' }).hardSurface).toBe(true);
    expect(recommend(snapshot, { panelRoute: 'both' }).hardSurface).toBe(true);
    expect(recommend(snapshot, { panelRoute: 'soft' }).hardSurface).toBe(false);
    expect(recommend(snapshot, { panelRoute: 'unsure' }).toCheck).toContain('panelRoute');
  });
  it('no panel-upgrade note any more', () => {
    expect(recommend(snapshot, {}).notes).not.toContain('panelUpgrade' as never);
  });
  it('clearance note', () => {
    const near = { ...snapshot, objects: [{ type: 'shed', x: 31, y: 15, w: 2, h: 2 }] };
    expect(minClearance(near)).toBe(2);
    expect(recommend(near, {}).notes).toContain('clearance');
    expect(recommend(snapshot, {}).notes).not.toContain('clearance');
  });
});

describe('recommend clearance with a model override', () => {
  it('measures clearance with the overridden model footprint', () => {
    // object spans x 30..31: 4 ft from the Twelve (x 14..26), 2 ft from the Sixteen (x 12..28)
    const twelve: PlannerSnapshot = { ...snapshot, model: 'twelve', objects: [{ type: 'shed', x: 30.5, y: 15, w: 1, h: 2 }] };
    expect(recommend(twelve, {}).notes).not.toContain('clearance');
    const r = recommend(twelve, {}, 'sixteen');
    expect(r.model).toBe('sixteen');
    expect(r.notes).toContain('clearance');
  });
});

describe('minClearance', () => {
  it('centred fixture is limited by the yard edges', () => {
    expect(minClearance(snapshot)).toBe(10);
  });
  it('rotation swaps the pod footprint', () => {
    expect(minClearance({ ...snapshot, rotation: 90 })).toBe(7); // x: 20 - 5 = 15, y: 15 - 8 = 7
  });
  it('overlap is zero', () => {
    expect(minClearance({ ...snapshot, objects: [{ type: 'tree', x: 20, y: 15, w: 4, h: 4 }] })).toBe(0);
  });
  it('is zero when the pod sits past the yard edge', () => {
    expect(minClearance({ ...snapshot, podX: 2 })).toBe(0);
  });
  it('measures diagonally between corners', () => {
    // pod spans x 12..28, y 10..20; box spans x 30..33, y 22..25, so the gap is 2 across and 2 down
    const s = { ...snapshot, objects: [{ type: 'tree', x: 31.5, y: 23.5, w: 3, h: 3 }] };
    expect(minClearance(s)).toBeCloseTo(Math.SQRT2 * 2, 10);
  });
});

describe('minClearance with an L-shaped lot', () => {
  // 40 x 30 lot with a 20 x 15 notch cut from the top right: the notch covers x 20..40, y 0..15.
  const lot = { shape: 'L', notchCorner: 'tr', notchW: 20, notchD: 15 } as const;
  const sixteenAt = (podX: number, podY: number): PlannerSnapshot => ({ ...snapshot, lot, podX, podY });
  it('a pod 1 ft below the notch gives 1', () => {
    // the Sixteen spans 16 x 10, so podY 21 spans y 16..26 and podX 30 spans x 22..38
    expect(minClearance(sixteenAt(30, 21))).toBe(1);
  });
  it('a pod 1 ft left of the notch gives 1', () => {
    // pod spans x 3..19 (1 ft short of the notch at x 20) and y 3..13; the yard edges are 3 ft away
    expect(minClearance(sixteenAt(11, 8))).toBe(1);
  });
  it('a pod inside the notch gives 0', () => {
    expect(minClearance(sixteenAt(30, 7))).toBe(0);
  });
  it('measures diagonally to the notch corner', () => {
    // pod spans x 3..19, y 17..27: 1 ft left of the notch and 2 ft below it, edges 3 ft away
    expect(minClearance(sixteenAt(11, 22))).toBeCloseTo(Math.sqrt(5), 10);
  });
  it('a house counts like any other object', () => {
    const s: PlannerSnapshot = { ...snapshot, objects: [{ type: 'house', x: 20, y: 3, w: 30, h: 6 }] };
    // pod spans y 10..20, house spans y 0..6: 4 ft apart
    expect(minClearance(s)).toBe(4);
    expect(minClearance({ ...s, objects: [{ type: 'house', x: 20, y: 15, w: 30, h: 6 }] })).toBe(0);
  });
  it('a rectangle lot gives the v3 results unchanged', () => {
    expect(minClearance(snapshot)).toBe(10);
    expect(minClearance({ ...snapshot, rotation: 90 })).toBe(7);
    expect(minClearance({ ...snapshot, podX: 2 })).toBe(0);
  });
  it('the clearance note uses the lot shape', () => {
    expect(recommend(sixteenAt(30, 21), {}).notes).toContain('clearance');
    expect(recommend(snapshot, {}).notes).not.toContain('clearance');
  });
});

describe('when and other quotes', () => {
  it('"as soon as possible" adds the timing check and the timing note', () => {
    const r = recommend(snapshot, { when: 'asap' });
    expect(r.toCheck).toEqual(['timing']);
    expect(r.notes).toContain('timing');
  });
  it('the other timing answers add neither', () => {
    for (const when of ['1to3', '3to6', 'later', 'exploring'] as const) {
      const r = recommend(snapshot, { when });
      expect(r.toCheck, when).toEqual([]);
      expect(r.notes, when).not.toContain('timing');
    }
  });
  it('another quote adds the otherQuote check; "not yet" does not', () => {
    expect(recommend(snapshot, { otherQuote: 'yes' }).toCheck).toEqual(['otherQuote']);
    expect(recommend(snapshot, { otherQuote: 'no' }).toCheck).toEqual([]);
  });
  it('access notes, typed or skipped, never add a check', () => {
    for (const accessNotes of ['', '   ', 'unsure', 'Gate code 1234']) {
      expect(recommend(snapshot, { truckAccess: 'no', accessNotes }).toCheck, accessNotes).toEqual([]);
    }
    expect(recommend(snapshot, { truckAccess: 'no' }).toCheck).toEqual([]);
  });
  it('the access notes never change the method or the base', () => {
    const plain = recommend(snapshot, { truckAccess: 'no', pathWidth: 'narrow', existingBase: 'slab' });
    const typed = recommend(snapshot, {
      truckAccess: 'no', pathWidth: 'narrow', existingBase: 'slab', accessNotes: 'a crane, a raised base, no gravel',
    });
    expect(typed.method).toBe(plain.method);
    expect(typed.base).toBe(plain.base);
    expect(typed).toEqual(plain);
  });

  describe('what is inside the pod', () => {
    const amps = (inside: InsideItem[]) => recommend(snapshot, { inside }).amps;
    it('power is 30A by default and 50A with a bathroom or kitchenette', () => {
      expect(recommend(snapshot, {}).amps).toBe(30);
      expect(amps([])).toBe(30);
      expect(amps(['none'])).toBe(30);
      expect(amps(['half'])).toBe(50);
      expect(amps(['shower'])).toBe(50);
      expect(amps(['kitchenette'])).toBe(50);
      expect(amps(['half', 'kitchenette'])).toBe(50);
    });
    it('"not sure" counts as 50A and goes on the rep list', () => {
      const r = recommend(snapshot, { inside: ['unsure'] });
      expect(r.amps).toBe(50);
      expect(r.toCheck).toContain('inside');
      expect(r.bathroom).toBe('none');
    });
    it('other answers do not add an inside check', () => {
      expect(recommend(snapshot, { inside: ['half', 'kitchenette'] }).toCheck).toEqual([]);
    });
    it('a kitchenette alone is not a bathroom', () => {
      const r = recommend(snapshot, { inside: ['kitchenette'] });
      expect(r.kitchenette).toBe(true);
      expect(r.bathroom).toBe('none');
      expect(planSteps(r, null).some((s) => s.id === 'water')).toBe(false);
    });
    it('bathroom comes from the half-bath and shower answers', () => {
      expect(recommend(snapshot, { inside: ['half'] }).bathroom).toBe('half');
      expect(recommend(snapshot, { inside: ['shower', 'kitchenette'] }).bathroom).toBe('shower');
      expect(recommend(snapshot, { inside: ['none'] }).kitchenette).toBe(false);
    });
    it('a dry kitchenette has no sink: 30A, no plumbing step, no swap note', () => {
      const r = recommend(snapshot, { inside: ['dryKitchenette'] });
      expect(r).toMatchObject({ dryKitchenette: true, kitchenette: false, bathroom: 'none', amps: 30 });
      expect(planSteps(r, null).some((s) => s.id === 'water')).toBe(false);
      expect(r.notes).not.toContain('dryKitchenette');
    });
    it('a kitchenette with a sink and no bath suggests the dry kitchenette; with a bath it does not', () => {
      expect(recommend(snapshot, { inside: ['kitchenette'] }).notes).toContain('dryKitchenette');
      expect(recommend(snapshot, { inside: ['half', 'kitchenette'] }).notes).not.toContain('dryKitchenette');
      expect(recommend(snapshot, { inside: ['half', 'dryKitchenette'] }).amps).toBe(50);
    });
    it('both kitchenettes at once is an error', () => {
      expect(() => recommend(snapshot, { inside: ['kitchenette', 'dryKitchenette'] })).toThrow(/both/);
    });
    it('both bathroom answers at once is an error', () => {
      expect(() => recommend(snapshot, { inside: ['half', 'shower'] })).toThrow(/both/);
    });
    it('a shower on a Twelve still adds the half-bath note', () => {
      const twelve = { ...snapshot, model: 'twelve' as const };
      expect(recommend(twelve, { inside: ['shower'] }).notes).toContain('twelveHalfBathOnly');
    });
    it('delivery is identical with a shower and with nothing', () => {
      for (const answers of [{}, { truckAccess: 'no' as const, pathWidth: 'narrow' as const }]) {
        const a = recommend(snapshot, { ...answers, inside: ['shower'] });
        const b = recommend(snapshot, { ...answers, inside: [] });
        expect(a.method).toBe(b.method);
        expect(a.craneFrom).toBe(b.craneFrom);
        expect(a.methodReason).toBe(b.methodReason);
      }
    });
  });
});
