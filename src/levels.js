import { collideCircle, wallPoly, istEinbau } from './collision.js';
import { roomFloorAt, wallZ, floorZ } from './rooms.js';
import { pointInPoly } from './geom2d.js';
import { stairSteps, stairTopAt } from './stairs.js';
import { trichterBei } from './leibung.js';

export const STEP_MAX = 22;       // cm: so hoch steigt man ohne Treppe auf (Schwelle, niedrige Stufe)
export const RISE_TARGET = 17;    // cm: Steigung je Stufe bei automatischer Stufenzahl
export const isWalk = (it) => it?.walk === 'platform' || it?.walk === 'stair';

const rad = (d) => (d * Math.PI) / 180;

export function toLocal(it, x, y) {
const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0));
const dx = x - it.x; const dy = y - it.y;
return { lx: dx * c + dy * s, ly: -dx * s + dy * c };
}

export { stairSteps, stairRise, stairTread } from './stairs.js';

export function surfaceOffset(it, x, y) {
const { lx, ly } = toLocal(it, x, y);
if (Math.abs(lx) > it.w / 2 || Math.abs(ly) > it.d / 2) return null;
if (it.walk === 'platform') return (it.y0 || 0) + it.h;
return stairTopAt(it, lx, ly);
}

export function baseFloor(p, derived, x, y) {
if (!derived) return 0;
const inner = Object.values(derived.rooms).find((d) => pointInPoly({ x, y }, d.inner));
if (inner) return floorZ(inner.room);
for (const w of Object.values(p.walls)) if (p.nodes[w.a] && p.nodes[w.b] && pointInPoly({ x, y }, wallPoly(p, w))) return wallZ(derived, w).open;
return trichterBei(derived.leibungen, { x, y })?.oz ?? roomFloorAt(derived, { x, y });
}

export const itemFloor = (derived, it, p = null) => {
if (!derived) return 0;
const q = istEinbau(it) ? vorDerFront(it) : it;
return p ? baseFloor(p, derived, q.x, q.y) : roomFloorAt(derived, q);
};
const vorDerFront = (it) => { const k = it.d / 2 + 2; return { x: it.x - Math.sin(rad(it.rot || 0)) * k, y: it.y + Math.cos(rad(it.rot || 0)) * k }; };

export function groundAt(p, derived, x, y, skipId = null) {
let best = baseFloor(p, derived, x, y);
for (const it of Object.values(p.items || {})) {
if (!isWalk(it) || it.id === skipId) continue;
const o = surfaceOffset(it, x, y);
if (o == null) continue;
best = Math.max(best, itemFloor(derived, it, p) + o);
}
return best;
}

export function itemBase(p, derived, it) {
if (isWalk(it) || istEinbau(it)) return itemFloor(derived, it, p);
return groundAt(p, derived, it.x, it.y, it.id);
}

export function walkMove(p, derived, from, to, r = 22, zLo = 20, zHi = 160) {
const ok = (P) => groundAt(p, derived, P.x, P.y) - groundAt(p, derived, from.x, from.y) <= STEP_MAX;
const tryTo = (T) => { const C = collideCircle(p, T, r, zLo, zHi); return ok(C) ? C : null; };
return tryTo(to) || tryTo({ x: to.x, y: from.y }) || tryTo({ x: from.x, y: to.y }) || from;
}
