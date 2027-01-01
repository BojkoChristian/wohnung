export const MIN_REST = 5;          // so viel Wand bleibt hinter der Nische stehen
export const MIN_TIEFE = 5;
export const STANDARD_TIEFE = 12;

export const isNiche = (o) => o?.kind === 'niche';
export const nischenSeite = (o) => (o.side === 'R' ? 'R' : 'L');
export const maxTiefe = (w) => Math.max(0, (w.thick || 12) - MIN_REST);
export const nischenTiefe = (w, o) => Math.min(o.depth || STANDARD_TIEFE, maxTiefe(w));

export const nischenText = (w, o) => [`${fmt(o.width)} × ${fmt(o.height)}`, `${fmt(nischenTiefe(w, o))} tief`, `ab ${fmt(o.sill || 0)}`].join(' · ');
const fmt = (v) => (Math.round(v * 10) / 10).toLocaleString('de-DE');

export function nischenPlan(ctx, w, o, pt, fill = '#fbfbfa', dash = [4, 3]) {
const s = nischenSeite(o) === 'L' ? 1 : -1; const face = s * (w.thick / 2); const back = face - s * nischenTiefe(w, o);
const P = [pt(o.pos, face + s * 0.5), pt(o.pos, back), pt(o.pos + o.width, back), pt(o.pos + o.width, face + s * 0.5)];
ctx.beginPath(); P.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
ctx.beginPath(); P.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
const a = pt(o.pos, face); const b = pt(o.pos + o.width, face);
ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
}

const fitsHeight = (o, z) => z.z0 >= (o.sill || 0) - 0.5 && z.z1 <= (o.sill || 0) + o.height + 0.5;
const nischenAn = (p, w, z) => Object.values(p.openings || {}).filter((o) => o.wallId === w.id && isNiche(o) && fitsHeight(o, z) && nischenTiefe(w, o) > 0);
const frame = (p, w) => {
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
return { A, len, ux: (B.x - A.x) / len, uy: (B.y - A.y) / len };
};

export function nischenTeile(p, w, it, z, enden = null) {
const list = nischenAn(p, w, z).filter((o) => Math.min(it.w, it.d) <= o.width + 0.5).sort((a, b) => a.pos - b.pos);
if (!list.length) return null;
const { A, len, ux, uy } = frame(p, w); const h = (w.thick || 12) / 2; const [ha, hb] = enden || [h, h];
const rect = (t0, t1, lo, hi) => [[t0, hi], [t1, hi], [t1, lo], [t0, lo]].map(([t, off]) => ({ x: A.x + ux * t - uy * off, y: A.y + uy * t + ux * off }));
const out = []; let at = -ha;
for (const o of list) {
const D = nischenTiefe(w, o); const left = nischenSeite(o) === 'L';
if (o.pos - at > 0.01) out.push(rect(at, o.pos, -h, h));
out.push(rect(o.pos, o.pos + o.width, left ? -h : -h + D, left ? h - D : h));
at = o.pos + o.width;
}
if (len + hb - at > 0.01) out.push(rect(at, len + hb, -h, h));
return out;
}

export function nischenRueck(p, w, it, side, z) {
const list = nischenAn(p, w, z).filter((o) => (nischenSeite(o) === 'L' ? 1 : -1) === side);
if (!list.length) return 0;
const { A, ux, uy } = frame(p, w); const r = ((it.rot || 0) * Math.PI) / 180; const c = Math.cos(r); const s = Math.sin(r);
const t = (it.x - A.x) * ux + (it.y - A.y) * uy; const half = Math.abs(ux * c + uy * s) * (it.w / 2) + Math.abs(-ux * s + uy * c) * (it.d / 2);   // halbe Ausdehnung entlang der Wand
const o = list.find((q) => t - half >= q.pos - 0.6 && t + half <= q.pos + q.width + 0.6);
return o ? nischenTiefe(w, o) : 0;
}
