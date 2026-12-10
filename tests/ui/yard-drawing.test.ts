// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { OBJECT_KINDS, yardSvg } from '../../src/assessment/ui/yard-drawing';
import type { PlannerSnapshot, YardObject } from '../../src/assessment/core/types';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1,
  objects: [
    { type: 'house', x: 20, y: 6, w: 30, h: 12 },
    { type: 'tree', x: 5, y: 25, w: 6, h: 6 },
  ],
};

function parse(svg: string): SVGSVGElement {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  return doc.documentElement as unknown as SVGSVGElement;
}

describe('yardSvg', () => {
  it('draws one pod and one element per object', () => {
    const svg = parse(yardSvg(snapshot));
    expect(svg.querySelectorAll('[data-pod]')).toHaveLength(1);
    expect(svg.querySelectorAll('[data-object]')).toHaveLength(2);
    expect(svg.querySelector('[data-object="house"]')!.textContent).toBe('House');
    expect(svg.querySelector('[data-object="tree"]')!.textContent).toBe('Tree');
  });

  it('draws a rectangle outline for a rectangular lot and an L for an L lot', () => {
    expect(parse(yardSvg(snapshot)).querySelector('[data-lot]')!.getAttribute('d')).toBe('M0 0H400V300H0Z');
    const l = parse(yardSvg({ ...snapshot, lot: { shape: 'L', notchCorner: 'tr', notchW: 10, notchD: 8 } }));
    // Six corners: the top-right 10 x 8 ft notch cut out.
    expect(l.querySelector('[data-lot]')!.getAttribute('d')).toBe('M0 0H300V80H400V300H0Z');
  });

  it('turns the pod with the rotation', () => {
    const at = (rotation: 0 | 90) => parse(yardSvg({ ...snapshot, rotation })).querySelector('[data-pod]')!.getAttribute('transform')!;
    expect(at(90)).toContain('rotate(90');
    expect(at(0)).toContain('translate(200 150)');
    expect(at(0)).not.toContain('rotate(90');
  });

  it('refuses an object kind it does not know, so nothing is drawn as an unlabelled box', () => {
    const weird = '<script>alert(1)</script>"&';
    expect(() => yardSvg({ ...snapshot, objects: [{ type: weird, x: 10, y: 10, w: 4, h: 4 }] })).toThrow(/unknown object kind/);
    expect(() => yardSvg({ ...snapshot, objects: [{ type: 'trampoline', x: 10, y: 10, w: 4, h: 4 }] })).toThrow(/trampoline/);
    // A key inherited from Object.prototype is not a kind either.
    expect(() => yardSvg({ ...snapshot, objects: [{ type: 'toString', x: 10, y: 10, w: 4, h: 4 }] })).toThrow(/unknown object kind/);
  });

  it('never puts text from the snapshot into the markup: labels come from a fixed map', () => {
    const weird = '<script>alert(1)</script>"&';
    const tree = { type: 'tree', label: weird, name: weird, x: 10, y: 10, w: 4, h: 4 } as YardObject;
    const out = yardSvg({ ...snapshot, objects: [tree] });
    expect(out).not.toContain(weird);
    expect(out).not.toContain('script');
    expect(out).not.toContain('alert');
    const svg = parse(out);
    expect(svg.querySelectorAll('[data-object]')).toHaveLength(1);
    expect(svg.querySelector('[data-object="tree"]')!.textContent).toBe('Tree');
  });

  it('knows exactly the planner\'s object kinds (YARD_OBJECT_DEFS in index.html)', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
    const start = html.indexOf('const YARD_OBJECT_DEFS = {');
    expect(start).toBeGreaterThan(-1);
    const block = html.slice(start, html.indexOf('\n};', start));
    const keys = Array.from(block.matchAll(/^\s*([A-Za-z_$][\w$]*)\s*:\s*\{/gm), (m) => m[1]);
    expect(keys.length).toBeGreaterThan(0);
    expect([...keys].sort()).toEqual(Object.keys(OBJECT_KINDS).sort());
  });

  it('refuses a coordinate that is not a finite number', () => {
    expect(() => yardSvg({ ...snapshot, podX: '20" onload="x' as unknown as number })).toThrow(/not a finite number/);
    expect(() => yardSvg({ ...snapshot, yardW: NaN })).toThrow(/not a finite number/);
  });
});
