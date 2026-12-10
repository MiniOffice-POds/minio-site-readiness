// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import {
  NO_DRAWING, baseOptionsDrawing, drawing, kitDrawing, overheadDrawing, panelDrawing, powerOptionsDrawing,
} from '../../src/assessment/ui/drawings';
import { BASE_EXPLAINER, POWER_EXPLAINER, questionCopy } from '../../src/assessment/ui/questions-copy';
import { KIT_EXPLAINER } from '../../src/assessment/ui/plan-copy';
import { QUESTION_ORDER as ALL_QUESTIONS } from '../../src/assessment/core/questions';
import { KIT_ACCESS_FT, MULE_TURN_FT } from '../../src/assessment/core/data';

// The budget screen shows its price lines and the questions on it are about the client: no drawing.
const QUESTION_ORDER = ALL_QUESTIONS.filter((id) => !(NO_DRAWING as readonly string[]).includes(id));

describe('drawings', () => {
  it('every question has a drawing whose callouts match its steps', () => {
    for (const model of ['twelve', 'sixteen', 'station'] as const) {
      for (const id of QUESTION_ORDER) {
        const svg = drawing(id, model);
        expect(svg.startsWith('<svg')).toBe(true);
        expect(svg).toContain('role="img"');
        const callouts = svg.match(/data-callout="\d+"/g) ?? [];
        expect(callouts.length).toBe(questionCopy(id, model).steps.length);
      }
    }
  });

  it('numbers the callouts 1 to n, in order', () => {
    for (const id of QUESTION_ORDER) {
      const found = [...drawing(id, 'sixteen').matchAll(/data-callout="(\d+)"/g)].map((m) => Number(m[1]));
      expect(found).toEqual(found.map((_, i) => i + 1));
    }
  });

  it('dimension labels use the model figures', () => {
    expect(drawing('pathWidth', 'twelve')).toContain('10 ft');
    expect(drawing('pathWidth', 'sixteen')).toContain('12 ft');
    expect(drawing('overhead', 'station')).toContain('13 ft');
    expect(drawing('turn', 'sixteen')).toContain('24 ft');
    expect(drawing('turn', 'twelve')).toContain('20 ft');
  });

  it('the turn drawing and the turn question use the same MULE_TURN_FT figure', () => {
    for (const model of ['twelve', 'sixteen', 'station'] as const) {
      const ft = `${MULE_TURN_FT[model]} ft`;
      expect(drawing('turn', model)).toContain(ft);
      expect(questionCopy('turn', model).options.find((o) => o.value === 'roomy')!.label).toContain(ft);
    }
  });

  it('the budget question has no drawing', () => expect(() => drawing('budget', 'sixteen')).toThrow(/budget/));
  it('the price screen questions and the access notes have no drawing', () => {
    for (const id of ['budget', 'when', 'otherQuote', 'accessNotes'] as const) {
      expect(() => drawing(id, 'sixteen'), id).toThrow(new RegExp(id));
    }
  });

  it('panel drawing exists', () => expect(panelDrawing()).toContain('role="img"'));

  it('no external references', () => {
    for (const id of QUESTION_ORDER) expect(drawing(id, 'sixteen')).not.toMatch(/href=|src=|url\(/);
    expect(panelDrawing()).not.toMatch(/href=|src=|url\(/);
  });
});

describe('v4 drawings and explainers (spec 7)', () => {
  const NEW: [string, string][] = [
    ['overheadDrawing', overheadDrawing('station')],
    ['powerOptionsDrawing', powerOptionsDrawing()],
    ['baseOptionsDrawing', baseOptionsDrawing()],
    ['kitDrawing', kitDrawing()],
  ];

  it.each(NEW)('%s parses as SVG, uses the brand red, loads nothing', (_name, svg) => {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.documentElement.tagName).toBe('svg');
    expect(svg).toContain('#ED3648');
    expect(svg).toContain('#535266');
    expect(svg).toContain('#E3CDBF');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('href=');
    expect(svg).not.toContain('$');
  });

  it("overheadDrawing is the overhead question's drawing and carries the model figure", () => {
    expect(overheadDrawing('station')).toContain('13 ft');
    expect(overheadDrawing('twelve')).not.toContain('13 ft');
    expect(drawing('overhead', 'sixteen')).toBe(overheadDrawing('sixteen'));
  });

  it('each explainer drawing has one callout per explainer item, numbered in order', () => {
    const ids = (svg: string) => [...svg.matchAll(/data-callout="(\d+)"/g)].map((m) => Number(m[1]));
    expect(ids(powerOptionsDrawing())).toEqual([1, 2]);
    expect(POWER_EXPLAINER.items.length).toBe(2);
    expect(ids(baseOptionsDrawing())).toEqual([1, 2, 3, 4, 5]);
    expect(BASE_EXPLAINER.items.length).toBe(5);
    expect(ids(kitDrawing())).toEqual([1, 2]);
    expect(KIT_EXPLAINER.items.length).toBe(2);
  });

  it('the power drawing states no amperage and names no parts', () => {
    expect(powerOptionsDrawing()).not.toMatch(/(30|50) ?a|amp|volt|nema|twist/i);
  });

  it('the kit drawing marks the opening from KIT_ACCESS_FT', () => {
    expect(kitDrawing()).toContain(`${KIT_ACCESS_FT} ft`);
  });
});
