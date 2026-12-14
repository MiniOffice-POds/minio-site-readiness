import { describe, it, expect } from 'vitest';
import { handoffAnswers, handoffUrl, PERMIT_GUIDE_URL } from '../../src/assessment/core/handoff';
import { MODEL_INPUTS } from '../../src/assessment/core/verdict-range';
import type { Answers, BaseKind, InsideItem, ModelId } from '../../src/assessment/core/types';

const RID = 'recABCDEFGHIJKLMN';
const params = (answers: Answers, model: ModelId = 'sixteen', qty = 1, base: BaseKind = 'gravel'): URLSearchParams =>
  new URL(handoffUrl(PERMIT_GUIDE_URL, RID, handoffAnswers(model, qty, answers, base))).searchParams;
const keys = (answers: Answers): string[] => Array.from(params(answers).keys());

describe('handoffUrl', () => {
  it('always carries from, rid, model and qty, on the Permit Guide address', () => {
    const url = new URL(handoffUrl(PERMIT_GUIDE_URL, RID, handoffAnswers('sixteen', 1, {}, 'gravel')));
    expect(PERMIT_GUIDE_URL).toBe('https://minio-permit-guide.vercel.app/');
    expect(url.origin + url.pathname).toBe('https://minio-permit-guide.vercel.app/');
    expect(url.searchParams.get('from')).toBe('readiness');
    expect(url.searchParams.get('rid')).toBe(RID);
    expect(url.searchParams.get('model')).toBe('Sixteen');
    expect(keys({})).toEqual(['from', 'rid', 'model', 'qty']);
  });

  it('names each model the way the Permit Guide does', () => {
    expect(params({}, 'twelve').get('model')).toBe('Twelve');
    expect(params({}, 'sixteen').get('model')).toBe('Sixteen');
    expect(params({}, 'station').get('model')).toBe('Station Pod');
  });

  it('adds the zip when known, trimmed, and leaves it out when blank', () => {
    expect(params({ zip: ' 98101 ' }).get('zip')).toBe('98101');
    expect(params({ zip: '' }).has('zip')).toBe(false);
    expect(params({ zip: '   ' }).has('zip')).toBe(false);
  });

  it('sends a US ZIP as its five digits, the only form the Permit Guide accepts', () => {
    expect(params({ zip: '98103-1234' }).get('zip')).toBe('98103');
    expect(params({ zip: '981 03' }).get('zip')).toBe('98103');
    expect(params({ zip: ' 98103 - 1234 ' }).get('zip')).toBe('98103');
    expect(handoffAnswers('sixteen', 1, { zip: '98103-1234' }, 'gravel').zip).toBe('98103');
  });

  it('leaves a Canadian postal code as typed, trimmed', () => {
    expect(handoffAnswers('sixteen', 1, { zip: ' V6B 1A1 ' }, 'gravel').zip).toBe('V6B 1A1');
  });

  describe('extras', () => {
    it('maps half, shower and kitchenette', () => {
      expect(params({ inside: ['half'] }).get('extras')).toBe('1/2 bath');
      expect(params({ inside: ['shower'] }).get('extras')).toBe('3/4 bath');
      expect(params({ inside: ['kitchenette'] }).get('extras')).toBe('Kitchenette');
      expect(params({ inside: ['kitchenette', 'shower'] }).get('extras')).toBe('3/4 bath,Kitchenette');
      expect(params({ inside: ['half', 'kitchenette'] }).get('extras')).toBe('1/2 bath,Kitchenette');
      expect(params({ inside: ['dryKitchenette'] }).get('extras')).toBe('Dry kitchenette');
      expect(params({ inside: ['half', 'dryKitchenette'] }).get('extras')).toBe('1/2 bath,Dry kitchenette');
    });
    it('never sends 3/4 bath for the Twelve, which the Permit Guide does not offer it on', () => {
      expect(params({ inside: ['shower'] }, 'twelve').has('extras')).toBe(false);
      expect(params({ inside: ['shower', 'kitchenette'] }, 'twelve').get('extras')).toBe('Kitchenette');
      expect(params({ inside: ['half'] }, 'twelve').get('extras')).toBe('1/2 bath');
      expect(params({ inside: ['half', 'kitchenette'] }, 'twelve').get('extras')).toBe('1/2 bath,Kitchenette');
      expect(params({ inside: ['shower'] }, 'station').get('extras')).toBe('3/4 bath');
    });
    it('only sends extras the Permit Guide shows and ticks, for every model and inside answer', () => {
      // The Permit Guide's rule, mirrored from minio-quoting-tool app.js (branch readiness-v4-handoff):
      // prepExtras (lines 337-343) hides "3/4 bath" unless the pod is over 120 sq ft, and the prefill
      // (lines 456-462) skips a hidden box. "1/2 bath" and "Kitchenette" always show. The two baths
      // are one group (lines 344-347): ticking one clears the other, so both can never stay ticked.
      // Since 83d41b2 the two kitchenettes are a group too, and "Dry kitchenette" always shows.
      const guideShows = (model: ModelId, extra: string): boolean =>
        extra === '3/4 bath' ? MODEL_INPUTS[model].sqft > 120 : ['1/2 bath', 'Kitchenette', 'Dry kitchenette'].includes(extra);
      const baths: InsideItem[][] = [[], ['half'], ['shower']];
      const insides: InsideItem[][] = [['none'], ['unsure'], []];
      for (const bath of baths) for (const kit of [[], ['kitchenette'], ['dryKitchenette']] as InsideItem[][]) insides.push([...bath, ...kit]);
      for (const model of ['twelve', 'sixteen', 'station'] as ModelId[]) {
        for (const inside of insides) {
          const sent = handoffAnswers(model, 1, { inside }, 'gravel').extras;
          const name = `${model} ${inside.join('+') || '(empty)'}`;
          for (const extra of sent) expect(guideShows(model, extra), `${name}: ${extra}`).toBe(true);
          expect(sent.filter((e) => e.includes('bath')).length, name).toBeLessThanOrEqual(1);
          expect(sent.filter((e) => e.includes('itchenette')).length, name).toBeLessThanOrEqual(1);
        }
      }
    });
    it('is left out for none, unsure or nothing answered', () => {
      expect(params({ inside: ['none'] }).has('extras')).toBe(false);
      expect(params({ inside: ['unsure'] }).has('extras')).toBe(false);
      expect(params({ inside: [] }).has('extras')).toBe(false);
      expect(params({}).has('extras')).toBe(false);
    });
  });

  describe('clearance', () => {
    const clearance = (a: Answers) => params(a).get('clearance');
    it('is yes when a truck reaches the spot', () => {
      expect(clearance({ truckAccess: 'yes' })).toBe('yes');
    });
    it('is yes for a wide path with clear overhead', () => {
      expect(clearance({ truckAccess: 'no', pathWidth: 'wide', overhead: 'clear' })).toBe('yes');
    });
    it('is yes for a narrow path that can be taken out, with clear overhead', () => {
      expect(clearance({ truckAccess: 'no', pathWidth: 'narrow', removable: 'fence', overhead: 'clear' })).toBe('yes');
      expect(clearance({ truckAccess: 'no', pathWidth: 'narrow', removable: 'other', overhead: 'clear' })).toBe('yes');
    });
    it('is no for a narrow path that cannot be taken out', () => {
      expect(clearance({ truckAccess: 'no', pathWidth: 'narrow', removable: 'no', overhead: 'clear' })).toBe('no');
    });
    it('is no when something other than branches is overhead', () => {
      expect(clearance({ truckAccess: 'no', pathWidth: 'wide', overhead: 'other' })).toBe('no');
    });
    it('is left out for unsure, branches and unanswered', () => {
      expect(clearance({ truckAccess: 'unsure' })).toBeNull();
      expect(clearance({ truckAccess: 'no', pathWidth: 'unsure', overhead: 'clear' })).toBeNull();
      expect(clearance({ truckAccess: 'no', pathWidth: 'wide', overhead: 'unsure' })).toBeNull();
      expect(clearance({ truckAccess: 'no', pathWidth: 'wide', overhead: 'branches' })).toBeNull();
      expect(clearance({ truckAccess: 'no', pathWidth: 'narrow', removable: 'unsure', overhead: 'clear' })).toBeNull();
      expect(clearance({ truckAccess: 'no', pathWidth: 'narrow', overhead: 'clear' })).toBeNull();
      expect(clearance({})).toBeNull();
    });
    it('ignores a stale answer to a question that is no longer asked', () => {
      expect(clearance({ truckAccess: 'yes', overhead: 'other', pathWidth: 'narrow', removable: 'no' })).toBe('yes');
    });
  });

  describe('turns', () => {
    const turns = (a: Answers) => params(a).get('turns');
    it('is yes for a tight turn that cannot be taken out', () => {
      expect(turns({ truckAccess: 'no', turn: 'tight', removable: 'no' })).toBe('yes');
    });
    it('is no for none or roomy', () => {
      expect(turns({ truckAccess: 'no', turn: 'none' })).toBe('no');
      expect(turns({ truckAccess: 'no', turn: 'roomy' })).toBe('no');
    });
    it('is left out for unsure, a tight turn that can be taken out, or unanswered', () => {
      expect(turns({ truckAccess: 'no', turn: 'unsure' })).toBeNull();
      expect(turns({ truckAccess: 'no', turn: 'tight', removable: 'fence' })).toBeNull();
      expect(turns({ truckAccess: 'no', turn: 'tight', removable: 'other' })).toBeNull();
      expect(turns({ truckAccess: 'no', turn: 'tight', removable: 'unsure' })).toBeNull();
      expect(turns({ truckAccess: 'no' })).toBeNull();
    });
    it('is no when a truck can drive up to the spot (the turn question is skipped then)', () => {
      expect(turns({ truckAccess: 'yes' })).toBe('no');
      expect(turns({ truckAccess: 'yes', turn: 'tight', removable: 'no' })).toBe('no');
    });
  });

  describe('power', () => {
    // Power lines are asked only when the mule is ruled out.
    const base: Answers = { truckAccess: 'no', pathWidth: 'narrow', removable: 'no' };
    it('maps yes and no', () => {
      expect(params({ ...base, powerLines: 'yes' }).get('power')).toBe('yes');
      expect(params({ ...base, powerLines: 'no' }).get('power')).toBe('no');
    });
    it('is left out for unsure, unanswered, or a question that was not asked', () => {
      expect(params({ ...base, powerLines: 'unsure' }).has('power')).toBe(false);
      expect(params(base).has('power')).toBe(false);
      expect(params({ truckAccess: 'yes', powerLines: 'yes' }).has('power')).toBe(false);
    });
  });

  describe('distance', () => {
    // The street distance is asked when the mule is ruled out and there are no power lines.
    const base: Answers = { truckAccess: 'no', pathWidth: 'narrow', removable: 'no', powerLines: 'no' };
    it('maps over150 to yes and the others to no', () => {
      expect(params({ ...base, streetDistance: 'over150' }).get('distance')).toBe('yes');
      expect(params({ ...base, streetDistance: 'upTo100' }).get('distance')).toBe('no');
      expect(params({ ...base, streetDistance: '100to150' }).get('distance')).toBe('no');
    });
    it('is left out for unsure, unanswered, or a question that was not asked', () => {
      expect(params({ ...base, streetDistance: 'unsure' }).has('distance')).toBe(false);
      expect(params(base).has('distance')).toBe(false);
      expect(params({ ...base, powerLines: 'yes', streetDistance: 'over150' }).has('distance')).toBe(false);
    });
  });

  describe('qty', () => {
    it('is always written, 1 included, so the Permit Guide skips its quantity screen', () => {
      expect(params({}, 'sixteen', 1).get('qty')).toBe('1');
      expect(params({}, 'sixteen', 3).get('qty')).toBe('3');
      expect(params({}, 'sixteen', 10).get('qty')).toBe('10');
    });
  });

  describe('base', () => {
    it('is written for an existing base or level ground', () => {
      expect(params({}, 'sixteen', 1, 'existing').get('base')).toBe('existing');
      expect(params({}, 'sixteen', 1, 'ground').get('base')).toBe('ground');
    });
    it('is left out for gravel and a raised base', () => {
      expect(params({}, 'sixteen', 1, 'gravel').has('base')).toBe(false);
      expect(params({}, 'sixteen', 1, 'raised').has('base')).toBe(false);
    });
  });

  describe('handoffAnswers', () => {
    it('returns null for each yes/no field that is left out, and keeps the rest', () => {
      expect(handoffAnswers('twelve', 2, {}, 'raised')).toEqual({
        model: 'twelve', qty: 2, zip: null, extras: [],
        clearance: null, turns: null, power: null, distance: null, base: null,
      });
    });
    it('carries the base only for an existing base or level ground', () => {
      expect(handoffAnswers('sixteen', 1, {}, 'existing').base).toBe('existing');
      expect(handoffAnswers('sixteen', 1, {}, 'ground').base).toBe('ground');
      expect(handoffAnswers('sixteen', 1, {}, 'gravel').base).toBeNull();
      expect(handoffAnswers('sixteen', 1, {}, 'raised').base).toBeNull();
    });
    it('trims the zip and uses the Permit Guide extra names', () => {
      const h = handoffAnswers('sixteen', 1, { zip: ' 98101 ', inside: ['kitchenette', 'shower'] }, 'gravel');
      expect(h.zip).toBe('98101');
      expect(h.extras).toEqual(['3/4 bath', 'Kitchenette']);
    });
  });

  it('never carries the name, email or phone', () => {
    // The function takes Answers only, so contact details cannot reach it; this guards against a future change.
    const answers = {
      zip: '98101', contact: { email: 'sam@example.com', firstName: 'Samantha', phone: '555-0142' },
    } as Answers;
    const url = handoffUrl(PERMIT_GUIDE_URL, RID, handoffAnswers('sixteen', 1, answers, 'gravel'));
    for (const secret of ['sam@example.com', 'sam%40example.com', 'Samantha', '555-0142', 'email', 'phone', 'name']) {
      expect(url).not.toContain(secret);
    }
  });
});
