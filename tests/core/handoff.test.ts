import { describe, it, expect } from 'vitest';
import { handoffUrl, PERMIT_GUIDE_URL } from '../../src/assessment/core/handoff';
import type { Answers, ModelId } from '../../src/assessment/core/types';

const RID = 'recABCDEFGHIJKLMN';
const params = (answers: Answers, model: ModelId = 'sixteen'): URLSearchParams =>
  new URL(handoffUrl(PERMIT_GUIDE_URL, RID, model, answers)).searchParams;
const keys = (answers: Answers): string[] => Array.from(params(answers).keys());

describe('handoffUrl', () => {
  it('always carries from, rid and model, on the Permit Guide address', () => {
    const url = new URL(handoffUrl(PERMIT_GUIDE_URL, RID, 'sixteen', {}));
    expect(PERMIT_GUIDE_URL).toBe('https://minio-permit-guide.vercel.app/');
    expect(url.origin + url.pathname).toBe('https://minio-permit-guide.vercel.app/');
    expect(url.searchParams.get('from')).toBe('readiness');
    expect(url.searchParams.get('rid')).toBe(RID);
    expect(url.searchParams.get('model')).toBe('Sixteen');
    expect(keys({})).toEqual(['from', 'rid', 'model']);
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

  describe('extras', () => {
    it('maps half, shower and kitchenette', () => {
      expect(params({ inside: ['half'] }).get('extras')).toBe('1/2 bath');
      expect(params({ inside: ['shower'] }).get('extras')).toBe('3/4 bath');
      expect(params({ inside: ['kitchenette'] }).get('extras')).toBe('Kitchenette');
      expect(params({ inside: ['kitchenette', 'shower'] }).get('extras')).toBe('3/4 bath,Kitchenette');
      expect(params({ inside: ['half', 'kitchenette'] }).get('extras')).toBe('1/2 bath,Kitchenette');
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
    it('is left out when the question was not asked', () => {
      expect(turns({ truckAccess: 'yes', turn: 'roomy' })).toBeNull();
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

  it('never carries the name, email or phone', () => {
    // The function takes Answers only, so contact details cannot reach it; this guards against a future change.
    const answers = {
      zip: '98101', contact: { email: 'sam@example.com', firstName: 'Samantha', phone: '555-0142' },
    } as Answers;
    const url = handoffUrl(PERMIT_GUIDE_URL, RID, 'sixteen', answers);
    for (const secret of ['sam@example.com', 'sam%40example.com', 'Samantha', '555-0142', 'email', 'phone', 'name']) {
      expect(url).not.toContain(secret);
    }
  });
});
