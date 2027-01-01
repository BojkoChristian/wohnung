import { itemPoly, istEinbau } from './collision.js';
import { itemBase } from './levels.js';

export const RAND = 0.5;     // cm: Die Öffnung ist seitlich so viel schmäler, die Seiten des Korpus decken die Schnittkante
export const KOPF = 0.2;     // cm: und oben so viel niedriger

const rad = (d) => (d * Math.PI) / 180;
export const einbauten = (p) => Object.values(p.items || {}).filter(istEinbau);
const parallel = (it, u) => Math.abs(-Math.sin(rad(it.rot || 0)) * u.x + Math.cos(rad(it.rot || 0)) * u.y) < 0.15;

export function einbauLoecher(p, derived, w) {
const list = einbauten(p); if (!list.length) return [];
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = Math.hypot(B.x - A.x, B.y - A.y); if (!(len > 0)) return [];
const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len }; const h = (w.thick || 12) / 2;
const out = [];
for (const it of list) {
if (!parallel(it, u)) continue;
const q = itemPoly(it); const off = q.map((c) => (c.x - A.x) * -u.y + (c.y - A.y) * u.x);
if (Math.min(...off) > h - 1 || Math.max(...off) < 1 - h) continue;   // liegt davor oder dahinter
const t = q.map((c) => (c.x - A.x) * u.x + (c.y - A.y) * u.y);
const t0 = Math.max(0, Math.min(...t) + RAND); const t1 = Math.min(len, Math.max(...t) - RAND); if (t1 - t0 < 5) continue;
const z0 = itemBase(p, derived, it) + (it.y0 || 0);
out.push({ t0, t1, z0, z1: z0 + it.h - KOPF });
}
return out.sort((a, b) => a.t0 - b.t0).filter((l, i, arr) => !i || l.t0 >= arr[i - 1].t1);
}

export function vorEinbau(it, { A, u, n, d }) {
if ((it.y0 || 0) > 2 || !parallel(it, u)) return null;
const q = itemPoly(it); const vor = q.map((c) => (c.x - A.x) * n.x + (c.y - A.y) * n.y);
if (Math.min(...vor) >= d || Math.max(...vor) <= 0) return null;
const t = q.map((c) => (c.x - A.x) * u.x + (c.y - A.y) * u.y);
return [Math.min(...t), Math.max(...t)];
}
