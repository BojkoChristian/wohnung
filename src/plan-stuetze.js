import { roomAt } from './rooms.js';
import { itemPoly, itemPolys, itemSolid, wallPoly, mtv } from './collision.js';
import { isWalk } from './levels.js';
import { isNiche } from './nische.js';
import { fail, needRoom, wallGeo } from './plan-ref.js';
import { STUETZE, isStuetze, pfettenPlaetze } from './stuetze.js';

const ABSTAND = 5;   // cm: so viel Luft bleibt zu Möbeln
const TUER = 90;     // cm: so weit vor einer Tür oder einem Durchgang steht keine

export function pfettenBezug(text) {
const m = typeof text === 'string' && text.trim().match(/^(?:(.+)\/)?(first)?pfette(?:\s*(?:nr\.?|#)?\s*(\d+))?$/i);
return m ? { room: m[1]?.trim(), first: !!m[2], nr: m[3] ? Number(m[3]) : null } : null;
}

function istFrei(p, it) {
const poly = itemPoly({ ...it, w: it.w + 2 * ABSTAND, d: it.d + 2 * ABSTAND });
if (Object.values(p.items).some((o) => o.id !== it.id && (itemSolid(o) || isWalk(o)) && itemPolys(o).some((q) => mtv(poly, q)))) return false;
if (Object.values(p.walls).some((w) => !w.hidden && !(w.z0 > 0) && mtv(itemPoly(it), wallPoly(p, w)))) return false;
return !Object.values(p.openings).some((o) => {
const w = p.walls[o.wallId]; if (!w || o.kind === 'window' || isNiche(o)) return false;
const g = wallGeo(p, w); const t = (it.x - g.A.x) * g.u.x + (it.y - g.A.y) * g.u.y; const n = Math.abs((it.x - g.A.x) * g.n.x + (it.y - g.A.y) * g.n.y);
return t > o.pos - it.w && t < o.pos + o.width + it.w && n < g.half + TUER;
});
}

export function stuetzeSetzen(ctx, i, { preset, item }) {
const { p, derived: d } = ctx.store; if (item ? !isStuetze(item) : preset !== STUETZE) return null;
const bezug = i.under !== undefined ? pfettenBezug(i.under) : null; if (i.under !== undefined && !bezug) return null;
const nurRaum = !item && i.room !== undefined && ['x', 'y', 'wall', 'over', 'spot'].every((k) => i[k] === undefined) && !Array.isArray(i.count);
if (!bezug && !nurRaum) return null;
if (bezug && (i.wall !== undefined || i.spot !== undefined)) fail('under: "Pfette" geht nicht zusammen mit wall oder spot');
const rid = i.room !== undefined || bezug?.room ? needRoom(p, d, bezug?.room || i.room) : item && bezug.nr === null && !bezug.first ? roomAt(d, item) : null;
const alle = pfettenPlaetze(p, d); const name = (r) => p.rooms[r].name; const liste = alle.map((q) => `Pfette ${q.nr} (${name(q.room)}, Unterkante ${Math.round(q.uk)})`).join(', ');
let da = alle.filter((q) => (!rid || q.room === rid) && (!bezug?.nr || q.nr === bezug.nr) && (!bezug?.first || q.first));
if (!da.length) { if (!bezug) return null; fail(`${rid ? `In ${name(rid)} ist ${bezug.nr ? `Pfette ${bezug.nr}` : 'so eine Pfette'} nicht zu sehen` : `„${i.under}“ gibt es nicht`}. Zu sehen: ${liste || 'keine'}`); }
const laengs = Math.abs(da[0].u.x) > 0.7 ? 'x' : 'y'; const quer = laengs === 'x' ? 'y' : 'x'; if (i[quer] !== undefined) fail(`${quer} ergibt sich aus der Pfette: nur ${laengs} angeben`);
da = da.sort((a, b) => b.s1 - b.s0 - (a.s1 - a.s0));
const w = Number(i.width ?? item?.w ?? 14); const tief = Number(i.depth ?? item?.d ?? w); const n = item ? 1 : Number(i.count ?? 1); const q = da[0];
const ort = (s) => ({ x: q.u.x * s + q.v.x * q.c, y: q.u.y * s + q.v.y * q.c }); const rot = (((Math.atan2(q.u.y, q.u.x) * 180) / Math.PI) % 180 + 180) % 180;
const { under, wall, ...rest } = i; void under; void wall; const text = `unter Pfette ${q.nr} in ${name(q.room)}, Unterkante ${Math.round(q.uk)} cm`;
const lage = { ...rest, room: name(q.room) === rest.room ? rest.room : q.room, rot: i.rot ?? rot }; const fest = ort(0)[quer] + 0;
if (i[laengs] !== undefined) return { i: { ...lage, [quer]: fest }, note: text };
const [a, b] = [ort(q.s0)[laengs], ort(q.s1)[laengs]].sort((x, y) => x - y);
if (n > 1) return { i: { ...lage, [laengs]: { spread: [a, b] }, [quer]: fest }, note: `${n} Stück ${text}, gleichmäßig verteilt` };
const mitte = (a + b) / 2; const rand = w / 2 + 1; const probe = (v) => ({ id: item?.id, w, d: tief, rot, h: 250, y0: 0, [laengs]: v, [quer]: fest });
let ziel = null; for (let k = 0; ziel === null && k * 5 <= (b - a) / 2 - rand; k++) for (const v of [mitte + k * 5, mitte - k * 5]) if (ziel === null && istFrei(p, probe(v))) ziel = v;
return { i: { ...lage, [laengs]: Math.round((ziel ?? mitte) * 100) / 100, [quer]: fest }, note: `${text}${ziel === null ? ' (dort steht überall etwas, darum in der Mitte)' : ''}. Andere Stelle: ${laengs} angeben` };
}
