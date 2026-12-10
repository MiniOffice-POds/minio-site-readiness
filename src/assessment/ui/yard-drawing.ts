// The client's yard on the verdict screen (spec 5.4): the lot outline, the yard objects and the pod,
// redrawn from the planner snapshot as a static SVG. It is built from numbers only: every coordinate
// is checked to be a finite number, and object labels come from the fixed OBJECT_KINDS map below, never
// from the snapshot's text. So the markup holds nothing the client typed and is safe for innerHTML.
import { MODELS } from '../core/data';
import type { PlannerSnapshot } from '../core/types';

const PX = 10; // SVG units per foot
const PAD = 12; // SVG units around the lot
const RED = '#ED3648';
const INK = '#535266';
const LAWN = '#EEF4E8';

// The planner's object kinds (YARD_OBJECT_DEFS in index.html): label, look. Labels are the planner's own.
const OBJECT_KINDS: Record<string, { label: string; round: boolean; fill: string; stroke: string }> = {
  house: { label: 'House', round: false, fill: '#8D8BA0', stroke: '#5F5D78' },
  tree: { label: 'Tree', round: true, fill: '#5B8B48', stroke: '#3D6030' },
  pool: { label: 'Pool', round: false, fill: '#74BBDB', stroke: '#4E8FAD' },
  patio: { label: 'Patio', round: false, fill: '#C2B49A', stroke: '#9A8E7A' },
  shed: { label: 'Shed', round: false, fill: '#A07848', stroke: '#7A5A32' },
  garden: { label: 'Garden', round: false, fill: '#6C9A54', stroke: '#4E7038' },
  hottub: { label: 'Hot tub', round: true, fill: '#8AB8D4', stroke: '#5A8CAE' },
  bush: { label: 'Bush', round: true, fill: '#4E7A38', stroke: '#345228' },
  deck: { label: 'Deck', round: false, fill: '#C8A878', stroke: '#A08050' },
};
// An object kind the map does not know is still drawn, as a plain grey box with no label.
const UNKNOWN_KIND = { label: '', round: false, fill: '#DDDCE3', stroke: INK };

/** Feet to SVG units, refusing anything that is not a finite number (a string would end up in the markup). */
function ft(n: unknown, what: string): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`yardSvg: ${what} is not a finite number: ${String(n)}`);
  return Math.round(n * PX * 100) / 100;
}

/** The lot outline as a path: the rectangle, or the rectangle with one corner notched out. */
function lotPath(s: PlannerSnapshot): string {
  const W = ft(s.yardW, 'yardW');
  const D = ft(s.yardD, 'yardD');
  if (s.lot.shape === 'rect') return `M0 0H${W}V${D}H0Z`;
  if (s.lot.shape !== 'L') throw new Error(`yardSvg: unknown lot shape: ${String((s.lot as { shape: unknown }).shape)}`);
  const nw = ft(s.lot.notchW, 'notchW');
  const nd = ft(s.lot.notchD, 'notchD');
  switch (s.lot.notchCorner) {
    case 'tl': return `M${nw} 0H${W}V${D}H0V${nd}H${nw}Z`;
    case 'tr': return `M0 0H${W - nw}V${nd}H${W}V${D}H0Z`;
    case 'br': return `M0 0H${W}V${D - nd}H${W - nw}V${D}H0Z`;
    case 'bl': return `M0 0H${W}V${D}H${nw}V${D - nd}H0Z`;
    default: throw new Error(`yardSvg: unknown notch corner: ${String(s.lot.notchCorner)}`);
  }
}

export function yardSvg(snapshot: PlannerSnapshot): string {
  const W = ft(snapshot.yardW, 'yardW');
  const D = ft(snapshot.yardD, 'yardD');
  const font = Math.round(Math.max(W, D) / 26);
  // text is always one of our own fixed strings (an OBJECT_KINDS label or a model name).
  const label = (x: number, y: number, text: string, color: string, halo: string): string =>
    `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${font}" font-weight="600" `
    + `fill="${color}" stroke="${halo}" stroke-width="${font / 4}" paint-order="stroke">${text}</text>`;

  const objects = snapshot.objects.map((o, i) => {
    const kind = Object.prototype.hasOwnProperty.call(OBJECT_KINDS, o.type) ? OBJECT_KINDS[o.type]! : UNKNOWN_KIND;
    const key = kind === UNKNOWN_KIND ? 'other' : o.type;
    const x = ft(o.x, `objects[${i}].x`);
    const y = ft(o.y, `objects[${i}].y`);
    const w = ft(o.w, `objects[${i}].w`);
    const h = ft(o.h, `objects[${i}].h`);
    const paint = `fill="${kind.fill}" stroke="${kind.stroke}" stroke-width="2"`;
    const shape = kind.round
      ? `<ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${h / 2}" ${paint}/>`
      : `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="4" ${paint}/>`;
    // key is either a key of OBJECT_KINDS or 'other', so it is one of our own strings.
    return `<g data-object="${key}">${shape}${kind.label ? label(x, y, kind.label, INK, '#fff') : ''}</g>`;
  }).join('');

  const model = MODELS[snapshot.model];
  if (!model) throw new Error(`yardSvg: unknown pod model: ${String(snapshot.model)}`);
  if (snapshot.rotation !== 0 && snapshot.rotation !== 90) throw new Error(`yardSvg: rotation must be 0 or 90: ${String(snapshot.rotation)}`);
  const pw = ft(model.w, 'pod width');
  const pd = ft(model.d, 'pod depth');
  const turn = snapshot.rotation === 90 ? ' rotate(90)' : '';
  const pod = `<g data-pod="" transform="translate(${ft(snapshot.podX, 'podX')} ${ft(snapshot.podY, 'podY')})${turn}">`
    + `<rect x="${-pw / 2}" y="${-pd / 2}" width="${pw}" height="${pd}" rx="3" fill="${RED}" stroke="#B02434" stroke-width="2"/></g>`;
  // The pod's label stays level whatever the rotation.
  const podLabel = label(ft(snapshot.podX, 'podX'), ft(snapshot.podY, 'podY'), model.name, '#fff', RED);

  // DRAFT for Fred: the drawing's screen reader label.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-PAD} ${-PAD} ${W + 2 * PAD} ${D + 2 * PAD}" role="img" `
    + 'aria-label="Your yard with the pod in place" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">'
    + `<path data-lot="" d="${lotPath(snapshot)}" fill="${LAWN}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
    + objects + pod + podLabel + '</svg>';
}
