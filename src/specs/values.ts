import { LEVEL_CUTOFF_TEXT, MODELS } from '../assessment/core/data';

export interface SpecValues {
  name: string;
  size: string;
  weight: string;
  inletCorner: string;
  levelCutoff: string;
  connection: string;
  inletPart: string;
  outletLine: string;
}

const ADVISOR_WEIGHT = 'ask your Mini·O advisor';

const POWER_50A = {
  connection: '50A, 240V',
  inletPart: 'a 50A twist-lock inlet (SS2-50R)',
  outletLine: 'An RV-style outlet, plus a NEMA 14-50P to SS2-50R cord.',
};

const POWER_30A = {
  connection: '30A, 120V',
  inletPart: 'a 30A inlet',
  outletLine: 'An outdoor outlet, plus a cord. Your Mini·O advisor confirms the inlet and cord parts.',
};

function lbs(n: number): string {
  return `${n.toLocaleString('en-US')} lbs`;
}

// Values for the contractor sheets. Returns null for an unknown model.
// Any door value other than "flipped" counts as the standard layout. Any amps value other than "30"
// counts as 50, the safe value. The 30A parts are not named until ops confirms them (spec 11, item 2).
export function specValues(model: string | null, door: string | null, amps: string | null): SpecValues | null {
  if (model === null || !Object.prototype.hasOwnProperty.call(MODELS, model)) return null;
  const m = MODELS[model as keyof typeof MODELS];

  let weight = ADVISOR_WEIGHT;
  if (m.weightLbs !== null) {
    weight = m.weightWithBathLbs !== null
      ? `${lbs(m.weightLbs)} (${lbs(m.weightWithBathLbs)} with a bathroom)`
      : lbs(m.weightLbs);
  }

  return {
    name: m.name,
    size: `${m.w} × ${m.d} ft`,
    weight,
    inletCorner: door === 'flipped' ? 'back left corner' : 'back right corner',
    levelCutoff: LEVEL_CUTOFF_TEXT,
    ...(amps === '30' ? POWER_30A : POWER_50A),
  };
}
