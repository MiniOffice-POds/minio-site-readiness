// Types for the vendored Permit Guide files (permit-guide-pricing.js, permit-guide-result.js).
declare module '*/permit-guide-pricing.js' {
  export type PricingAnswers = {
    model: 'Twelve' | 'Sixteen' | 'Station Pod';
    sqft: number;
    width: number;
    qty: number;
    extras: string[];
    zip: string;
    result: string;
    branch: 'permitted' | 'diy';
    base?: 'existing' | 'ground';
  };
  export type QuoteLine = { label: string; sub?: string; amount: number | string };
  export function createPricing(
    answers: PricingAnswers,
    chosen: { extras: string[] },
  ): { quoteLines(): QuoteLine[] };
}

declare module '*/permit-guide-result.js' {
  export type ResultInput = {
    branch: 'permitted' | 'diy';
    sqft: number;
    extras: string[];
    clearance: 'yes' | 'no';
    turns: 'yes' | 'no';
    power: 'yes' | 'no';
    distance: 'yes' | 'no';
  };
  export function resultFor(input: ResultInput): string | null;
}
