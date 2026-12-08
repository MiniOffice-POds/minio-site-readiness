import type { Answers } from '../../src/assessment/core/types';

// Every kind of recommendation the rules can produce, so a price cannot slip into any of them.
export const FIXTURES: Record<string, Answers> = {
  default: {},
  talk: { truckAccess: 'no', overhead: 'other', powerLines: 'yes', kitAccess: 'no' },
  shedMule: { truckAccess: 'no', pathWidth: 'wide', turn: 'none', overhead: 'clear', pathGround: 'shortSteps' },
  crane: { truckAccess: 'no', pathWidth: 'narrow', powerLines: 'no', streetDistance: '100to150' },
  kit: { truckAccess: 'no', pathWidth: 'narrow', powerLines: 'yes', kitAccess: 'yes' },
  raised: { existingBase: 'none', groundFlat: 'steep' },
  ground: { existingBase: 'none', groundFlat: 'flat', surface: 'grass' },
  bathroom: { inside: ['half'], panelDistance: '50to100', panelRoute: 'both' },
  unsure: { truckAccess: 'unsure', inside: ['unsure'], budget: 'over' },
  asap: { when: 'asap', otherQuote: 'yes' },
};
