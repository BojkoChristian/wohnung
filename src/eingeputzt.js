import { itemPoly, mtv } from './collision.js';
import { bauVon } from './engine/moebel.js';
import { netz } from './engine/netz.js';
import { wandPolys, kaminWand, kamine } from './kamin.js';

const wandTeile = (it) => (it?.bau ? (bauVon(it)?.teile || []).filter((t) => t.werk === 'wand') : []);
export const wandRollen = (it) => [...new Set(wandTeile(it).map((t) => t.rolle))].filter((r) => !it.werk?.[r]);
export const istEingeputzt = (it) => wandTeile(it).length > 0;

export function wandDahinter(p, it) {
const r = ((it.rot || 0) * Math.PI) / 180; const vorn = { x: -Math.sin(r), y: Math.cos(r) }; const nah = itemPoly({ ...it, w: it.w + 2, d: it.d + 2 }); let best = null;
for (const { w, poly } of wandPolys(p)) {
const hit = mtv(nah, poly); if (!hit) continue;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
const n = -u.y * vorn.x + u.x * vorn.y; if (Math.abs(n) < 0.7) continue;   // steht seitlich
const off = (it.x - A.x) * -u.y + (it.y - A.y) * u.x; if (off * n < 0) continue;   // Wand vor dem Möbel
const t = nah.map((q) => (q.x - A.x) * u.x + (q.y - A.y) * u.y); const breit = Math.min(len + w.thick / 2, Math.max(...t)) - Math.max(-w.thick / 2, Math.min(...t));
if (!best || breit > best.breit) best = { breit, side: w.sides?.[off > 0 ? 'L' : 'R'] };
}
return best?.side || kaminWand(p, it);
}

export const eingebauteKamine = (p) => { const da = Object.values(p.items).filter(istEingeputzt); return new Set(da.length ? kamine(p).filter((k) => da.some((it) => mtv(itemPoly({ ...it, w: it.w + 1, d: it.d + 1 }), itemPoly(k)))).map((k) => k.id) : []); };

const FUSS = 9; const fuesse = new WeakMap();
function fuss(it) {
const erg = bauVon(it);
if (!fuesse.has(erg)) {
const out = [];
for (const t of wandTeile(it)) { const g = netz(t); for (let i = 0; i < g.pos.length; i += 3) if (g.pos[i + 1] < FUSS) out.push([g.pos[i] - erg.masse.b / 2, g.pos[i + 2] - erg.masse.t / 2]); }
if (erg.aussparung && out.length) { const [x0, z0, x1, z1] = erg.aussparung; for (let z = z0; z <= z1; z++) out.push([x0 - erg.masse.b / 2, z - erg.masse.t / 2], [x1 - erg.masse.b / 2, z - erg.masse.t / 2]); }   // Kamin darin: gehört dazu
fuesse.set(erg, out);
}
return fuesse.get(erg);
}
export function verdeckt(it, { A, u, n, d }) {
if ((it.y0 || 0) > 2) return null;
const r = ((it.rot || 0) * Math.PI) / 180; const c = Math.cos(r); const s = Math.sin(r); let von = Infinity; let bis = -Infinity;
for (const [x, z] of fuss(it)) {
const dx = it.x + x * c - z * s - A.x; const dy = it.y + x * s + z * c - A.y; const q = dx * n.x + dy * n.y; if (q < d - 1.2 || q > d + 1.2) continue;
const t = dx * u.x + dy * u.y; von = Math.min(von, t); bis = Math.max(bis, t);
}
return bis - von > 1 ? [von, bis] : null;
}
