import { wallLen } from './model.js';
import { sizeText, sillText, fitsWall } from './openings.js';

const axes = (b) => { const c = Math.cos(b.ang || 0); const s = Math.sin(b.ang || 0); return [{ x: c, y: s }, { x: -s, y: c }]; };
export function boxesHit(a, b) {
const A = axes(a); const B = axes(b);
const reach = (q, Q, n) => q.hw * Math.abs(Q[0].x * n.x + Q[0].y * n.y) + q.hh * Math.abs(Q[1].x * n.x + Q[1].y * n.y);
return [...A, ...B].every((n) => Math.abs((a.x - b.x) * n.x + (a.y - b.y) * n.y) < reach(a, A, n) + reach(b, B, n) - 0.01);
}

export function wallBox(p, w, S, sc) {
const A = S(p.nodes[w.a]); const B = S(p.nodes[w.b]);
return { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, hw: Math.hypot(B.x - A.x, B.y - A.y) / 2, hh: (w.thick * sc) / 2, ang: Math.atan2(B.y - A.y, B.x - A.x), wall: w.id };
}

export function placeOpeningLabels(p, derived, S, sc, { measure, size = 11, taken = [], only = null }) {
const out = []; const busy = [...taken, ...Object.values(p.walls).filter((w) => !w.hidden).map((w) => wallBox(p, w, S, sc))];
for (const o of Object.values(p.openings)) {
if (o.kind !== 'window' || (only && !only(o))) continue;
const w = p.walls[o.wallId]; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len; const t = o.pos + o.width / 2;
const C = S({ x: A.x + ux * t, y: A.y + uy * t }); const L = o.width * sc;
const one = [`${sizeText(o)} · ${sillText(o)}`]; const two = [sizeText(o), sillText(o)];
const wide = (ls) => Math.max(...ls.map(measure));
const lines = wide(one) <= L + size ? one : wide(two) <= L + size * 3 ? two : null; if (!lines) continue;
let ang = Math.atan2(uy, ux); if (ang > Math.PI / 2 + 0.01 || ang < -Math.PI / 2 + 0.01) ang += Math.PI;
const hh = (lines.length * size * 1.15) / 2; const sides = derived.wallSides[w.id] || {};
const order = !sides.L ? [1, -1] : [-1, 1];   // zuerst die Seite ohne Raum
const g = derived.leibungen?.[o.id]; const vor = (sd) => (g && sd === -g.s ? (g.N - g.T) * sc : 0);   // Kasten einer Trichter-Leibung
const spots = [0, 1.3, 2.6].flatMap((k) => order.map((sd) => ({ sd, off: Math.max((w.thick * sc) / 2 + vor(sd), size) + hh + size * (0.3 + k) })));
for (const { sd, off } of spots) {
const box = { x: C.x - uy * sd * off, y: C.y + ux * sd * off, hw: wide(lines) / 2 + 2, hh, ang };
if (busy.some((b) => boxesHit(box, b))) continue;
busy.push(box); out.push({ id: o.id, lines, x: box.x, y: box.y, ang, fits: fitsWall(p, derived, o) }); break;
}
}
return out;
}

export function drawOpeningLabels(ctx, p, derived, S, sc, { size = 11, taken = [], color = '#1f5f99', warn = color, only = null } = {}) {
ctx.save(); ctx.font = `${size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
const list = placeOpeningLabels(p, derived, S, sc, { measure: (t) => ctx.measureText(t).width, size, taken, only });
for (const l of list) {
ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.ang); ctx.fillStyle = l.fits ? color : warn;
l.lines.forEach((t, i) => ctx.fillText(t, 0, (i - (l.lines.length - 1) / 2) * size * 1.15)); ctx.restore();
}
ctx.restore();
return list;
}
