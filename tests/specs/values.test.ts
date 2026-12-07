import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { specValues } from '../../src/specs/values';
import { LEVEL_CUTOFF_TEXT } from '../../src/assessment/core/data';

describe('specValues', () => {
  it('Sixteen, flipped door', () => {
    expect(specValues('sixteen', 'flipped', '50')).toEqual({
      name: 'Sixteen',
      size: '16 × 10 ft',
      weight: '7,200 lbs (8,000 lbs with a bathroom)',
      inletCorner: 'back left corner',
      levelCutoff: '¼ in. per foot',
      connection: '50A, 240V',
      inletPart: 'a 50A twist-lock inlet (SS2-50R)',
      outletLine: 'An RV-style outlet, plus a NEMA 14-50P to SS2-50R cord.',
    });
  });

  it('Twelve has a single weight and a standard inlet corner', () => {
    expect(specValues('twelve', 'standard', '50')).toEqual({
      name: 'Twelve',
      size: '12 × 8 ft',
      weight: '4,600 lbs',
      inletCorner: 'back right corner',
      levelCutoff: '¼ in. per foot',
      connection: '50A, 240V',
      inletPart: 'a 50A twist-lock inlet (SS2-50R)',
      outletLine: 'An RV-style outlet, plus a NEMA 14-50P to SS2-50R cord.',
    });
  });

  it('Station weight is left to the advisor; no door means standard', () => {
    const v = specValues('station', null, null);
    expect(v?.weight).toBe('ask your Mini·O advisor');
    expect(v?.inletCorner).toBe('back right corner');
  });

  it('an unknown door value counts as standard', () => {
    expect(specValues('sixteen', 'sideways', null)?.inletCorner).toBe('back right corner');
  });

  it('level cutoff comes from LEVEL_CUTOFF_TEXT', () => {
    expect(specValues('twelve', null, null)?.levelCutoff).toBe(LEVEL_CUTOFF_TEXT);
  });

  it('the base sheet fills the level cutoff from data, not hard-coded text', () => {
    const html = readFileSync(resolve(__dirname, '../../contractor/base.html'), 'utf-8');
    expect(html).toContain('data-field="levelCutoff"');
    expect(html).not.toMatch(/&frac14; in\. per foot|¼ in\. per foot/);
  });

  it('returns null for an unknown or missing model', () => {
    expect(specValues('nine', null, null)).toBeNull();
    expect(specValues(null, null, null)).toBeNull();
  });

  describe('amperage', () => {
    it('30 gives the 30A connection', () => {
      expect(specValues('sixteen', null, '30')?.connection).toBe('30A, 120V');
    });
    it('50 gives the 50A connection', () => {
      expect(specValues('sixteen', null, '50')?.connection).toBe('50A, 240V');
    });
    it('a missing or unknown amps value shows 50A, the safe value', () => {
      for (const amps of [null, '', '40', 'abc', '30A']) {
        expect(specValues('sixteen', null, amps)?.connection).toBe('50A, 240V');
      }
    });
    it('the 30A sheet names no part numbers; the advisor confirms them', () => {
      const v = specValues('sixteen', null, '30')!;
      const blob = `${v.inletPart} ${v.outletLine}`;
      expect(blob).not.toMatch(/SS2-50R|14-50P|50A/);
      expect(v.outletLine).toContain('Your Mini·O advisor confirms');
    });
    it('the power sheet fills the amperage from data, not hard-coded text', () => {
      const html = readFileSync(resolve(__dirname, '../../contractor/power.html'), 'utf-8');
      for (const f of ['connection', 'inletPart', 'outletLine']) expect(html).toContain(`data-field="${f}"`);
      expect(html).not.toMatch(/50A|SS2-50R|14-50P/);
    });
  });
});
