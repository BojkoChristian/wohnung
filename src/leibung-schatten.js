import * as THREE from 'three';
import { ort, lage, rand, obenBei, bankWerk } from './leibung.js';
import { itemPolys } from './collision.js';

const M = 0.01;
const PX = 2;          // Bildpunkte je cm
const KANTE = 0.5;     // Stärke in der Kante, gemessen am Schatten unter Möbeln
const LUFT = 0.12;     // cm vor der Fläche

function bild(w, h, malen) { const c = document.createElement('canvas'); c.width = Math.max(2, Math.ceil(w * PX)); c.height = Math.max(2, Math.ceil(h * PX)); const ctx = c.getContext('2d'); ctx.scale(PX, PX); malen(ctx); const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; }
function verlauf(ctx, a, b, n, weit, stark) {
const g = ctx.createLinearGradient(a[0], a[1], a[0] + n[0] * weit, a[1] + n[1] * weit); for (const [k, v] of [[0, 1], [0.25, 0.55], [0.55, 0.2], [1, 0]]) g.addColorStop(k, `rgba(0,0,0,${v * stark})`);
ctx.fillStyle = g; ctx.beginPath(); for (const [q, m] of [[a, 0], [b, 0], [b, weit], [a, weit]]) ctx.lineTo(q[0] + n[0] * m, q[1] + n[1] * m); ctx.fill();
}

export function trichterSchatten(p, derived, mat) {
const out = [];
const flaeche = (g, map, ecken) => {   // ecken: [{ t, n, y, u, v }] im Kreis
const pos = []; const uv = []; for (const i of [0, 1, 2, 0, 2, 3]) { const e = ecken[i]; const q = ort(g, e.t, e.n); pos.push(q.x * M, (g.oz + e.y) * M, q.y * M); uv.push(e.u, e.v); }
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
const m = new THREE.Mesh(geo, mat(map)); m.renderOrder = 1; m.raycast = () => {}; out.push(m);
};
for (const g of Object.values(derived.leibungen || {})) {
const [l, r] = rand(g, 0); const R = g.pos + g.W; const B = r - l; const D = g.D; const vor = bankWerk(g.bank) ? -1 : 0;
const boden = bild(B, D - vor, (ctx) => {
ctx.translate(-l, -vor); const L = Math.hypot(g.sl, D); const Q = Math.hypot(g.sr, D);
ctx.beginPath(); ctx.moveTo(l, vor); ctx.lineTo(l, 0); ctx.lineTo(g.pos, D); ctx.lineTo(R, D); ctx.lineTo(r, 0); ctx.lineTo(r, vor); ctx.clip();
verlauf(ctx, [l, 0], [g.pos, D], [D / L, -g.sl / L], 9, KANTE); verlauf(ctx, [r, 0], [R, D], [-D / Q, -g.sr / Q], 9, KANTE); verlauf(ctx, [l, D], [r, D], [0, -1], 6, KANTE * 0.8);
const dinge = Object.values(p.items).filter((it) => it.bank?.id === g.id && it.schatten !== false);
ctx.shadowColor = 'rgba(0,0,0,.95)'; ctx.shadowBlur = 5 * PX; ctx.shadowOffsetX = 4000 * PX; ctx.fillStyle = '#000';   // nur der Schatten zählt, die Form liegt außerhalb
for (const it of dinge) {
const [fx, fy, k] = Array.isArray(it.schatten) ? it.schatten : [0, 0, 0.78]; const w = ((it.rot || 0) * Math.PI) / 180; const m = lage(g, { x: it.x + fx * it.w * Math.cos(w) - fy * it.d * Math.sin(w), y: it.y + fx * it.w * Math.sin(w) + fy * it.d * Math.cos(w) });
const q = itemPolys(it)[0].map((e) => lage(g, e)); const halb = (s) => ((Math.max(...q.map((e) => e[s])) - Math.min(...q.map((e) => e[s]))) / 2) * k;
ctx.beginPath(); ctx.ellipse(m.t - 4000, m.n, halb('t'), halb('n'), 0, 0, 2 * Math.PI); ctx.fill();
}
});
flaeche(g, boden, [{ t: l, n: vor, u: 0, v: 0 }, { t: r, n: vor, u: 1, v: 0 }, { t: r, n: D, u: 1, v: 1 }, { t: l, n: D, u: 0, v: 1 }].map((e) => ({ ...e, y: g.sill + LUFT * 2 })));
const seite = bild(40, 100, (ctx) => { verlauf(ctx, [0, 100], [40, 100], [0, -1], 10, KANTE * 0.9); verlauf(ctx, [0, 0], [40, 0], [0, 1], 9, KANTE * 0.7); verlauf(ctx, [40, 0], [40, 100], [-1, 0], 12, KANTE * 0.6); });
for (const [t0, t1, d] of [[l, g.pos, 1], [r, R, -1]]) flaeche(g, seite, [{ t: t0 + LUFT * d, n: 0, y: g.sill, u: 0, v: 1 }, { t: t1 + LUFT * d, n: D, y: g.sill, u: 1, v: 1 }, { t: t1 + LUFT * d, n: D, y: g.head, u: 1, v: 0 }, { t: t0 + LUFT * d, n: 0, y: g.hi, u: 0, v: 0 }]);
const oben = bild(100, 40, (ctx) => { verlauf(ctx, [0, 40], [100, 40], [0, -1], 12, KANTE * 0.6); verlauf(ctx, [0, 0], [0, 40], [1, 0], 9, KANTE * 0.7); verlauf(ctx, [100, 0], [100, 40], [-1, 0], 9, KANTE * 0.7); });
flaeche(g, oben, [{ t: l, n: 0, u: 0, v: 0 }, { t: r, n: 0, u: 1, v: 0 }, { t: R, n: D, u: 1, v: 1 }, { t: g.pos, n: D, u: 0, v: 1 }].map((e) => ({ ...e, y: obenBei(g, e.n) - LUFT * 1.5 })));
}
return out;
}
