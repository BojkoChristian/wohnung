import { addSkylight } from './model.js';
import { dist, clamp, pointInPoly } from './geom2d.js';
import { SKY_DEFAULT, SKY_PROBLEMS, skyPose, skyCorners, skySize, skyGaps, snapSky, fitSkylight, putSkylight, flatAt, reach, skyProblem, dragSkyCorner, besideSky, skyRoom } from './skylights.js';

export const SKY_HINTS = {
tool: 'Dach-/Deckenfenster: in einen Raum klicken, Größe oben wählen. An der Schräge richtet es sich von selbst aus. Geht auch in 3D auf die eingeblendete Decke. Alt: ohne Einrasten.',
paste: 'Kopie einsetzen: in einen Raum klicken, auch mehrmals (Alt: ohne Einrasten). Esc beendet.',
};
const roomOf = (ed, sk) => ed.d.rooms[skyRoom(ed.d, sk)];

export function skyRect(ed, sk) {
const d = roomOf(ed, sk);
return d ? skyPose(d, sk) : { flat: true, t: { x: 1, y: 0 }, n: { x: 0, y: 1 }, cos: 1, hw: sk.w / 2, hd: sk.l / 2 };
}
const isPaste = (ed) => ed.tool === 'paste' && ed.clip?.kind === 'sky';
export const placing = (ed) => ed.tool === 'sky' || isPaste(ed);

export function preview(ed, raw, alt = false) {
const rid = skyRoom(ed.d, raw); if (!rid) return null;
const at = flatAt(ed.d.rooms[rid], raw); let first = null;
for (const flat of [at, !at]) {
const c = isPaste(ed) ? ed.clip : null;
const size = c || ed.hooks.skySize?.(flat) || SKY_DEFAULT[flat ? 'flat' : 'slope'];
let sk = { x: raw.x, y: raw.y, w: size.w, l: size.l, ...(c?.rot !== undefined ? { rot: c.rot } : {}), ...(c?.frame ? { frame: c.frame } : {}) };
if (!alt && flat === at) sk = snapSky(ed.p, ed.d, sk, rid);
first = first || sk;
const f = fitSkylight(ed.p, ed.d, sk, { room: rid, flat, maxShift: reach(sk) });
if (f) return { ok: true, room: rid, flat, sk: putSkylight({ ...sk }, f) };
}
return { ok: false, room: rid, flat: at, sk: first };
}
export function place(ed, raw, alt = false) {
const g = preview(ed, raw, alt); if (!g) return null;
if (!g.ok) { ed.hooks.toast?.(`Hier ist kein Platz für ein Fenster mit ${skySize(g.sk)} cm.`); return null; }
let id;
ed.store.apply((p) => { id = addSkylight(p, g.sk.x, g.sk.y); Object.assign(p.skylights[id], g.sk); });
ed.dirty = true;
if (isPaste(ed)) return id;
ed.setTool('select'); ed.select({ type: 'sky', id });
return id;
}

export function change(ed, id, patch, key = null) {
const sk = ed.p.skylights[id]; if (!sk) return false;
const d = roomOf(ed, sk); const moved = 'x' in patch || 'y' in patch;
if (!d) { ed.store.apply((p) => { Object.assign(p.skylights[id], patch); }, key); return true; }   // lag schon außerhalb: frei änderbar, damit man es zurückholen kann
const flat = flatAt(d, sk); const want = { ...sk, ...(flat ? { rot: sk.rot || 0 } : {}), ...patch };
const grow = Math.abs(want.w - sk.w) + Math.abs(want.l - sk.l);
const broken = skyProblem(ed.p, ed.d, sk);
const to = moved ? skyRoom(ed.d, want) : null;   // eingetippte Lage hinter einer Wand unter anderer Decke: genau dort, wenn es passt
const f = (to && to !== d.room.id && fitSkylight(ed.p, ed.d, want, { room: to, maxShift: 0.2 }))
|| fitSkylight(ed.p, ed.d, want, { room: d.room.id, flat: moved ? null : flat, maxShift: moved || broken ? Infinity : 'rot' in patch ? reach(want) / 2 : grow / 2 + 1 });
if (!f) { ed.hooks.toast?.(moved ? 'Dort ist kein Platz.' : `Kein Platz für ${skySize(want)} cm${'rot' in patch ? ' mit dieser Drehung' : ''}.`); return false; }
if (moved && f.shift > 0.3) ed.hooks.toast?.('Weiter geht es nicht, an die nächste freie Stelle gesetzt.');
const { x, y, ...rest } = patch; void x; void y;
ed.store.apply((p) => { putSkylight(Object.assign(p.skylights[id], rest), f); }, key);
if ('w' in patch || 'l' in patch) ed.hooks.skyUsed?.(f.flat, want);
ed.dirty = true;
return true;
}
export function applyGap(ed, g, v) {
const sk = ed.p.skylights[g.id]; if (!sk) return;
change(ed, g.id, { x: sk.x + g.dir.x * (g.len - v), y: sk.y + g.dir.y * (g.len - v) }, `gap-${g.id}`);
}
export function rotate(ed, id, deg) {
const sk = ed.p.skylights[id]; const d = sk && roomOf(ed, sk);
if (!d || !flatAt(d, sk)) { ed.hooks.toast?.('An der Dachschräge richtet sich das Fenster von selbst aus.'); return false; }
return change(ed, id, { rot: Math.round((((deg % 360) + 360) % 360) * 10) / 10 }, `skyrot-${id}`);
}

export function beginDrag(ed, id, raw) {
const sk = ed.p.skylights[id];
ed.drag = { kind: 'sky', id, start: raw, from: { ...sk }, gx: raw.x - sk.x, gy: raw.y - sk.y, moved: false };
}
export function dragStep(ed, d, raw, alt) {
const sk = ed.p.skylights[d.id]; if (!sk) { ed.drag = null; return; }
if (d.kind === 'skyrot') {
let deg = (Math.atan2(raw.x - sk.x, -(raw.y - sk.y)) * 180) / Math.PI;
deg = alt ? Math.round(deg) : Math.round(deg / 15) * 15; deg = ((deg % 360) + 360) % 360;
if (deg === (sk.rot || 0)) return;
const f = fitSkylight(ed.p, ed.d, { ...d.from, rot: deg }, { flat: true, maxShift: reach(sk) / 2 });
d.moved = true;
if (f) ed.store.apply((p) => { putSkylight(Object.assign(p.skylights[d.id], { rot: deg }), f); }, `skyrot-${d.id}`);
return;
}
if (d.kind === 'skysize') {
const q = dragSkyCorner(ed.p, ed.d, d.from, d.sx, d.sy, { x: raw.x - d.gx, y: raw.y - d.gy }, alt ? 1 : 5);
if (!q || (q.w === sk.w && q.l === sk.l)) return;
d.moved = true;
ed.store.apply((p) => { Object.assign(p.skylights[d.id], q); }, `skysize-${d.id}`);
const r = roomOf(ed, sk); if (r) ed.hooks.skyUsed?.(flatAt(r, sk), q);
return;
}
if (!d.moved && !d.in3d && dist(raw, d.start) * ed.view.s < 4) return;   // Zittern beim Anklicken verschiebt nichts
const o = skyRect(ed, d.from); const vx = raw.x - d.start.x; const vy = raw.y - d.start.y;
let a = vx * o.t.x + vy * o.t.y; let b = vx * o.n.x + vy * o.n.y;
const hold = alt ? 0 : d.in3d ? 5 : Math.max(3, 6 / ed.view.s);   // quer zur Zugrichtung bleibt es in der Spur
if (Math.abs(a) < hold && Math.abs(b) > Math.abs(a)) a = 0; else if (Math.abs(b) < hold && Math.abs(a) > Math.abs(b)) b = 0;
let want = { ...d.from, x: d.from.x + o.t.x * a + o.n.x * b, y: d.from.y + o.t.y * a + o.n.y * b };
const r = skyRoom(ed.d, want) || skyRoom(ed.d, raw) || skyRoom(ed.d, sk); if (!r) { if (!skyRoom(ed.d, d.from)) ed.store.apply((p) => { Object.assign(p.skylights[d.id], { x: want.x, y: want.y }); }, `sky-${d.id}`); return; }
if (!alt) {
const s = snapSky(ed.p, ed.d, want, r); const mx = s.x - want.x; const my = s.y - want.y;
const sa = a ? mx * o.t.x + my * o.t.y : 0; const sb = b ? mx * o.n.x + my * o.n.y : 0;
want = { ...want, x: want.x + o.t.x * sa + o.n.x * sb, y: want.y + o.t.y * sa + o.n.y * sb };
}
const here = ed.d.rooms[skyRoom(ed.d, d.from)];
if (want.rot === undefined && here && flatAt(here, d.from)) want.rot = 0;
const f = fitSkylight(ed.p, ed.d, want, { room: r });
d.moved = true;
if (f && (f.x !== sk.x || f.y !== sk.y)) ed.store.apply((p) => { putSkylight(p.skylights[d.id], f); }, `sky-${d.id}`);
}

export function handles(ed, id) {
const sk = ed.p.skylights[id]; if (!sk) return [];
const o = skyRect(ed, sk);
const out = skyCorners(sk, o).map((c, i) => ({ kind: 'skycorner', x: c.x, y: c.y, sx: [-1, 1, 1, -1][i], sy: [-1, -1, 1, 1][i], cursor: 'nwse-resize', sq: true }));
const k = o.hd + 26 / ed.view.s;
if (o.flat && roomOf(ed, sk)) out.push({ kind: 'skyrot', x: sk.x - o.n.x * k, y: sk.y - o.n.y * k, cursor: 'grab', rot: true });
return out;
}
export function startHandle(ed, h, raw) {
const id = ed.sel.id; const from = { ...ed.p.skylights[id] };
ed.drag = h.kind === 'skyrot' ? { kind: 'skyrot', id, from, moved: false } : { kind: 'skysize', id, from, sx: h.sx, sy: h.sy, gx: raw.x - h.x, gy: raw.y - h.y, moved: false };
}

export function copy(ed) {
const sk = ed.p.skylights[ed.sel.id]; if (!sk) return false;
const d = roomOf(ed, sk);
ed.clip = { kind: 'sky', w: sk.w, l: sk.l, ...(sk.frame ? { frame: sk.frame } : {}), ...(d && flatAt(d, sk) ? { rot: sk.rot || 0 } : {}) };
return true;
}
export function duplicate(ed) {
const sk = ed.p.skylights[ed.sel.id]; if (!copy(ed)) return;
const at = besideSky(ed.p, ed.d, sk); if (!at) { ed.startPaste(); return; }
let id; ed.store.apply((p) => { id = addSkylight(p, at.x, at.y); Object.assign(p.skylights[id], { w: sk.w, l: sk.l, ...(sk.rot !== undefined ? { rot: sk.rot } : {}), ...(sk.frame ? { frame: sk.frame } : {}) }); });
ed.select({ type: 'sky', id });
}

function drawOne(ed, sk, o, { sel = false, bad = false, ghost = false } = {}) {
const { ctx } = ed; const q = skyCorners(sk, o).map((c) => ed.toScreen(c));
const line = bad ? '#d92d20' : sel || ghost ? '#3b6ef6' : '#2b7bb0';
ctx.beginPath(); q.forEach((c, i) => (i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y))); ctx.closePath();
ctx.fillStyle = bad && ghost ? 'rgba(217,45,32,.18)' : 'rgba(150,205,240,.45)'; ctx.fill();
ctx.strokeStyle = line; ctx.lineWidth = sel || ghost ? 2.5 : 1.5; ctx.stroke();
ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y); ctx.lineTo(q[2].x, q[2].y); ctx.moveTo(q[1].x, q[1].y); ctx.lineTo(q[3].x, q[3].y); ctx.lineWidth = 1; ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
const wide = Math.max(o.hw, o.hd) * 2 * ed.view.s;
if (!ghost && !(ed.showDims && (sel || wide > 40))) return;
const txt = `${skySize(sk)}`; const c = ed.toScreen(sk);
let a = o.hw >= o.hd ? Math.atan2(o.t.y, o.t.x) : Math.atan2(o.n.y, o.n.x); a -= Math.round(a / Math.PI) * Math.PI; if (a <= -Math.PI / 2 + 1e-6) a += Math.PI; if (a >= Math.PI / 2 - 1e-6) a -= Math.PI;
ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(a);
ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
const tw = ctx.measureText(txt).width + 8;
ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.roundRect(-tw / 2, -8, tw, 16, 4); ctx.fill();
ctx.fillStyle = line; ctx.fillText(txt, 0, 0.5); ctx.restore();
}
export function drawAll(ed) {
for (const sk of Object.values(ed.p.skylights)) drawOne(ed, sk, skyRect(ed, sk), { sel: ed.sel?.type === 'sky' && ed.sel.id === sk.id, bad: !!skyProblem(ed.p, ed.d, sk) });
}
export function labelSpot(ed, d, c) {
const P = ed.toScreen(c);
for (const sk of ed.elecView ? [] : Object.values(ed.p.skylights)) {
const q = skyCorners(sk, skyRect(ed, sk)).map((k) => ed.toScreen(k)); const ys = q.map((k) => k.y); const xs = q.map((k) => k.x);
if (P.x + 32 < Math.min(...xs) || P.x - 32 > Math.max(...xs) || P.y + 18 < Math.min(...ys) || P.y - 18 > Math.max(...ys)) continue;
for (const y of [Math.min(...ys) - 22, Math.max(...ys) + 20]) if (pointInPoly(ed.toPlan(P.x, y), d.inner)) return { x: P.x, y };
}
return P;
}
export function drawGhost(ed) {
const g = placing(ed) && ed.elecGhost && !ed.drag ? preview(ed, ed.elecGhost, ed.altKey) : null; ed.skyGhost = g; if (!g) return;
drawOne(ed, g.sk, skyPose(ed.d.rooms[g.room], g.sk), { ghost: true, bad: !g.ok });
if (g.ok) return;
const { ctx } = ed; const c = ed.toScreen(ed.elecGhost); const txt = 'kein Platz';
ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
const tw = ctx.measureText(txt).width + 12; const x = clamp(c.x + 14, 4, ed.c.width / ed.dpr - tw - 4);
ctx.fillStyle = '#d92d20'; ctx.fillRect(x, c.y - 30, tw, 20); ctx.fillStyle = '#fff'; ctx.fillText(txt, x + 6, c.y - 20);
}
export function gaps(ed) {
const g = ed.skyGhost; if (placing(ed)) return g?.ok ? skyGaps(ed.p, ed.d, g.sk) : [];
const id = ed.drag ? (/^sky/.test(ed.drag.kind) ? ed.drag.id : null) : ed.tool === 'select' && ed.sel?.type === 'sky' ? ed.sel.id : null;
const sk = id && ed.p.skylights[id]; return sk ? skyGaps(ed.p, ed.d, sk) : null;
}
export const problemText = (ed, sk) => SKY_PROBLEMS[skyProblem(ed.p, ed.d, sk)] || '';
