export type ModelId = 'twelve' | 'sixteen' | 'station';
export type PodUse = 'office' | 'studio' | 'guest' | 'other';
/** type is a planner object name such as 'tree', 'pool' or 'house'. */
export interface YardObject { type: string; x: number; y: number; w: number; h: number } // x,y = centre, feet
export type NotchCorner = 'tl' | 'tr' | 'bl' | 'br';
/** The lot: the yardW x yardD rectangle, or that rectangle with a notchW x notchD notch cut from one corner. */
export type LotShape = { shape: 'rect' }
  | { shape: 'L'; notchCorner: NotchCorner; notchW: number; notchD: number };
export interface PlannerSnapshot {
  model: ModelId; rotation: 0 | 90; yardW: number; yardD: number; lot: LotShape;
  podX: number; podY: number; // pod centre, feet
  podUse: PodUse; objects: YardObject[];
  /** How many pods, an integer from 1 to 10. */
  qty: number;
}
/** 'kitchenette' has a sink (plumbing); 'dryKitchenette' has no sink, so no plumbing. */
export type InsideItem = 'half' | 'shower' | 'kitchenette' | 'dryKitchenette' | 'none' | 'unsure';
export type Band = 'lt25' | '25to50' | '50to100' | 'gt100' | 'unsure';
export interface Answers {
  budget?: 'yes' | 'stretch' | 'over' | 'unsure';
  /** Answered on the price screen, under the budget. Optional: never in QUESTION_ORDER. */
  when?: 'asap' | '1to3' | '3to6' | 'later' | 'exploring';
  /** Answered on the price screen, under the budget. Optional: never in QUESTION_ORDER. */
  otherQuote?: 'yes' | 'no';
  zip?: string;
  truckAccess?: 'yes' | 'no' | 'unsure';
  pathWidth?: 'wide' | 'narrow' | 'unsure';
  turn?: 'none' | 'roomy' | 'tight' | 'unsure';
  removable?: 'fence' | 'other' | 'no' | 'unsure';
  overhead?: 'clear' | 'branches' | 'other' | 'unsure';
  pathGround?: 'solid' | 'soft' | 'shortSteps' | 'steep' | 'unsure';
  powerLines?: 'no' | 'yes' | 'unsure';
  streetDistance?: 'upTo100' | '100to150' | 'over150' | 'unsure';
  kitAccess?: 'yes' | 'no' | 'unsure';
  /** Optional free text at the end of "Getting it there", at most 500 characters. Never read by the rules; '' means skipped. */
  accessNotes?: string;
  existingBase?: 'slab' | 'gravel' | 'deck' | 'none' | 'unsure';
  groundFlat?: 'flat' | 'steep' | 'unsure';
  surface?: 'grass' | 'dirt' | 'other' | 'unsure';
  /** What the pod will have inside. A set of ticks: 'half' and 'shower' never both, nor the two kitchenettes; 'none' and 'unsure' stand alone. */
  inside?: InsideItem[];
  panelDistance?: Band;
  panelRoute?: 'soft' | 'hard' | 'both' | 'unsure';
}
export type QuestionId = keyof Answers;
export type Method = 'tiltTrailer' | 'shedMule' | 'crane' | 'kit' | 'talk';
export type BaseKind = 'gravel' | 'existing' | 'raised' | 'ground';
export type ReasonCode = 'truckNo' | 'pathNarrow' | 'pathTurn' | 'overheadLow' | 'pathSteep'
  | 'powerLines' | 'tooFar' | 'noKitAccess' | 'existingBase' | 'steepGround' | 'surfaceGround';
export type ToCheckCode = QuestionId | 'timing' | 'baseSlab' | 'baseGravel' | 'baseDeck';
export type NoteCode = 'softGround' | 'twelveHalfBathOnly' | 'dryKitchenette' | 'kitUnloading' | 'clearance' | 'timing';
export interface Recommendation {
  model: ModelId; method: Method; craneFrom: 3000 | 4000 | null; base: BaseKind;
  methodReason: ReasonCode | null; baseReason: ReasonCode | null;
  /** kitchenette: with a sink. dryKitchenette: without a sink, no plumbing. Never both. */
  bathroom: 'none' | 'half' | 'shower'; kitchenette: boolean; dryKitchenette: boolean;
  /** Power: 30A by default, 50A with a bathroom or a kitchenette with a sink, and when the client is not sure. */
  amps: 30 | 50; door: 'standard' | 'flipped';
  ramps: boolean; takeDown: 'fence' | 'other' | null; hardSurface: boolean;
  toCheck: ToCheckCode[]; notes: NoteCode[];
}
export type PriceRegion = 'WA' | 'WA_OTHER' | 'CA_NORTH' | 'CA_SOUTH' | 'NJ_NY' | 'VA_PA_MD';
export type Factory = 'WA' | 'TN';
export interface Location {
  input: string; country: 'US' | 'CA'; shippingKey: string; // Appendix A row name
  region: PriceRegion | null; inCoverage: boolean; factory: Factory | null;
}
export interface CostLine {
  id: 'shipping' | 'install' | 'base' | 'power' | 'plumbing' | 'ramps';
  low: number; high: number; andUp: boolean; reference: boolean;
}
export interface SideItem { id: 'crane' | 'raisedBase' | 'shippingQuoted'; from: number | null }
export type CostSummary =
  | { mode: 'talk' }
  | { mode: 'range'; low: number; high: number; andUp: boolean;
      lines: CostLine[]; side: SideItem[]; locationKnown: boolean };
export interface LeadTime { minWeeks: number; maxWeeks: number }
