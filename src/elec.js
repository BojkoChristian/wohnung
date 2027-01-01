import { projectOnSegment, pointInPoly } from './geom2d.js';
import { wallLen } from './model.js';
import { wallFace, cornerDist } from './wallspan.js';
import { ceilingAt } from './rooms.js';
import { partsOf } from './dividers.js';

export const ELEC_CATS = ['Steckdosen', 'Schalter', 'Leuchten', 'Daten & Sonstiges'];
const K = (cat, name, short, y, extra = {}) => ({ cat, name, short, y, ...extra });
export const ELEC_KINDS = {
socket: K('Steckdosen', 'Steckdose 1-fach', 'SD', 30),
socket2: K('Steckdosen', 'Steckdose 2-fach', 'SD2', 30),
socket3: K('Steckdosen', 'Steckdose 3-fach', 'SD3', 30),
socketWork: K('Steckdosen', 'Steckdose Arbeitsfläche', 'SDA', 105),
socketDrehstrom: K('Steckdosen', 'Herd / Drehstrom (400 V)', 'HD', 30),
switch: K('Schalter', 'Ausschalter', 'S', 105),
switchChange: K('Schalter', 'Wechselschalter', 'W', 105),
switchSeries: K('Schalter', 'Serienschalter', 'SS', 105),
dimmer: K('Schalter', 'Dimmer', 'D', 105),
lampWall: K('Leuchten', 'Wandauslass', 'WL', 170, { light: true }),
lampCeiling: K('Leuchten', 'Deckenauslass', 'DL', 0, { light: true, ceiling: true }),
data: K('Daten & Sonstiges', 'Netzwerkdose (LAN)', 'LAN', 30),
tv: K('Daten & Sonstiges', 'Antenne / TV', 'TV', 30),
junction: K('Daten & Sonstiges', 'Abzweigdose', 'AD', 220),
};
export const isCeiling = (e) => !!ELEC_KINDS[e.kind]?.ceiling;
export const isSwitch = (e) => ELEC_KINDS[e.kind]?.cat === 'Schalter';
export const isLamp = (e) => !!ELEC_KINDS[e.kind]?.light;

let counter = 0;
const newId = () => `e${Date.now().toString(36)}${(counter++).toString(36)}${Math.floor(Math.random() * 1e3)}`;

export function addElecWall(p, kind, wallId, pos, side) {
const w = p.walls[wallId];
if (!w) return null;
const id = newId();
const len = wallLen(p, w);
const e = { id, kind, wallId, pos: Math.min(Math.max(0, Math.round(pos * 100) / 100), len), side: side === 'R' ? 'R' : 'L', y: ELEC_KINDS[kind]?.y ?? 100, group: '', note: '' };
e.y = freeHeight(p, e, e.y);
p.elec[id] = e;
return id;
}

export const STACK_TOL = 2;
export const STACK_STEP = 7;
const sameSpot = (a, b) => a.wallId === b.wallId && a.side === b.side && Math.abs(a.pos - b.pos) <= STACK_TOL;

export function freeHeight(p, e, y, ignore = []) {
const ys = Object.values(p.elec).filter((o) => o.id !== e.id && !ignore.includes(o.id) && !isCeiling(o) && sameSpot(o, e)).map((o) => o.y).sort((a, b) => a - b);
for (const v of ys) if (Math.abs(v - y) < STACK_STEP) y = v + STACK_STEP;
return y;
}

const SYMBOL_EXTENT = {
socketDrehstrom: [0, 3.6, 1], switch: [0.5, 1.7, 0.4], switchChange: [0.5, 1.7, 0.4], switchSeries: [0.5, 1.9, 0.4], dimmer: [0.5, 2, 0.4],
lampWall: [0.3, 1.4, 0.6], data: [0, 1.7, 1], tv: [0, 1.7, 1], junction: [0.1, 1.1, 0.5], lampCeiling: [1, 1, 0],
};
const extent = (kind) => SYMBOL_EXTENT[kind] || [0, 2.85, 1];
const STACK_GAP = 0.4;

export function elecStacks(p) {
const list = []; const out = new Map();
for (const e of Object.values(p.elec || {})) {
if (isCeiling(e) || !p.walls[e.wallId]) continue;
let st = list.find((q) => sameSpot(q.base, e));
if (!st) { st = { base: e, ids: [], top: 0 }; list.push(st); }
const [below, above] = extent(e.kind);
const lift = st.ids.length ? st.top + STACK_GAP + below : 0;
out.set(e.id, { st, i: st.ids.length, lift });
st.ids.push(e.id); st.top = lift + above;
}
for (const [id, v] of out) out.set(id, { ids: v.st.ids, i: v.i, lift: v.lift, top: v.st.top });
return out;
}

export const nextLift = (stack, kind) => stack.top + STACK_GAP + extent(kind)[0];

export function stackElec(p, kind, onId) {
const on = p.elec[onId];
if (!on || isCeiling(on) || !ELEC_KINDS[kind] || ELEC_KINDS[kind].ceiling) return null;
const id = addElecWall(p, kind, on.wallId, on.pos, on.side);
if (!id) return null;
p.elec[id].pos = on.pos;
p.elec[id].y = freeHeight(p, p.elec[id], ELEC_KINDS[kind].y);
return id;
}

export function unstackElec(p, id, step = 20) {
const e = p.elec[id]; const w = e && p.walls[e.wallId];
if (!w) return false;
const len = wallLen(p, w);
const others = Object.values(p.elec).filter((o) => o.id !== id && !isCeiling(o) && o.wallId === e.wallId && o.side === e.side);
for (let d = step; d <= len; d += step) for (const pos of [e.pos + d, e.pos - d]) {
if (pos < 0 || pos > len || others.some((o) => Math.abs(o.pos - pos) <= STACK_TOL)) continue;
e.pos = pos; return true;
}
return false;
}

export function symbolCenter(p, e, S, r, lift = 0) {
const pl = elecPlace(p, e); const b = S(pl);
const d = isCeiling(e) ? 0 : (lift + extent(e.kind)[2]) * r;
return { x: b.x + pl.n.x * d, y: b.y + pl.n.y * d };
}

export function addElecCeiling(p, kind, x, y) {
const id = newId();
p.elec[id] = { id, kind, wallId: null, x: Math.round(x), y: Math.round(y), group: '', note: '' };
return id;
}

export function clampElec(p) {
for (const e of Object.values(p.elec || {})) {
if (isCeiling(e)) { if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) delete p.elec[e.id]; continue; }
const w = p.walls[e.wallId];
if (!w) { delete p.elec[e.id]; continue; }
e.pos = Math.min(Math.max(0, e.pos), wallLen(p, w));
}
}

export function elecOnSplit(p, wid, newWid, d) {
for (const e of Object.values(p.elec || {})) {
if (e.wallId !== wid || e.pos < d) continue;
e.wallId = newWid; e.pos = Math.max(0, e.pos - d);
}
}

export function elecPlace(p, e) {
if (isCeiling(e)) return { x: e.x, y: e.y, n: { x: 0, y: 0 }, u: { x: 1, y: 0 }, th: 0 };
const w = p.walls[e.wallId];
const A = p.nodes[w.a]; const B = p.nodes[w.b];
const len = wallLen(p, w) || 1;
const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
const nL = { x: -u.y, y: u.x };
const s = e.side === 'R' ? -1 : 1;
const n = { x: nL.x * s, y: nL.y * s };
const th = w.thick / 2;
return { x: A.x + u.x * e.pos + n.x * th, y: A.y + u.y * e.pos + n.y * th, n, u, th, axis: { x: A.x + u.x * e.pos, y: A.y + u.y * e.pos } };
}

export function nearestWallSide(p, P, tol) {
let best = null;
for (const w of Object.values(p.walls)) {
if (w.hidden) continue;   // an Luft lässt sich nichts befestigen
const A = p.nodes[w.a]; const B = p.nodes[w.b];
const pr = projectOnSegment(P, A, B);
const lim = w.thick / 2 + tol;
if (pr.d > lim || (best && pr.d >= best.d)) continue;
const len = wallLen(p, w) || 1;
const nx = -(B.y - A.y) / len; const ny = (B.x - A.x) / len;
const side = (P.x - pr.Q.x) * nx + (P.y - pr.Q.y) * ny >= 0 ? 'L' : 'R';
best = { w, d: pr.d, pos: pr.t * len, side };
}
return best;
}

export function locate(p, derived, e) {
if (isCeiling(e)) {
for (const d of Object.values(derived.rooms)) {
if (!pointInPoly(e, d.center)) continue;
const xs = d.inner.map((q) => q.x); const ys = d.inner.map((q) => q.y);
return { roomId: d.room.id, room: d.room.name, wall: 0, wallLabel: 'Decke', fromLeft: Math.round(e.x - Math.min(...xs)), fromTop: Math.round(e.y - Math.min(...ys)), height: Math.round(ceilingAt(derived, d.room.id, e.x, e.y)) };
}
return { roomId: null, room: 'außerhalb', wall: 0, wallLabel: 'Decke', fromLeft: 0, fromTop: 0, height: 250 };
}
const rid = (derived.wallSides[e.wallId] || {})[e.side];
const d = rid && derived.rooms[rid];
const f = wallFace(p, e.wallId, e.side); const at = { fromLeft: Math.round(cornerDist(f, e.pos)), wallLength: Math.round(f.hi - f.lo), height: e.y };
if (!d) return { roomId: null, room: 'außen', wall: 0, wallLabel: 'Außenwand', ...at };
const i = d.loop.findIndex((h) => h.wid === e.wallId);
return { roomId: rid, room: d.room.name, wall: i + 1, wallLabel: `Wand ${i + 1}`, ...at };
}

export function elecList(p, derived) {
const roomOrder = Object.keys(derived.rooms);
const rows = Object.values(p.elec || {}).map((e) => ({ e, loc: locate(p, derived, e) }));
const ro = (id) => (id ? roomOrder.indexOf(id) : 999);
rows.sort((a, b) => ro(a.loc.roomId) - ro(b.loc.roomId) || a.loc.wall - b.loc.wall || a.loc.fromLeft - b.loc.fromLeft);
rows.forEach((r, i) => { r.no = i + 1; });
return rows;
}

export function elecSummary(p) {
const m = new Map();
for (const e of Object.values(p.elec || {})) m.set(e.kind, (m.get(e.kind) || 0) + 1);
return Object.keys(ELEC_KINDS).filter((k) => m.has(k)).map((k) => ({ kind: k, name: ELEC_KINDS[k].name, count: m.get(k) }));
}

export function elecLinks(p) {
const byGroup = new Map();
for (const e of Object.values(p.elec || {})) {
const g = (e.group || '').trim();
if (!g || !(isSwitch(e) || isLamp(e))) continue;
if (!byGroup.has(g)) byGroup.set(g, []);
byGroup.get(g).push(e);
}
const out = [];
for (const list of byGroup.values()) for (const s of list.filter(isSwitch)) for (const l of list.filter(isLamp)) out.push([s.id, l.id]);
return out;
}

export function elecCsv(p, derived) {
const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const lines = [['Nr', 'Raum', 'Wand', 'Art', 'Kürzel', 'Höhe über Boden (cm)', 'Abstand von linker Ecke (cm)', 'Gruppe/Stromkreis', 'Bemerkung'].map(q).join(';')];
for (const { e, loc, no } of elecList(p, derived)) {
lines.push([no, loc.room, loc.wallLabel, ELEC_KINDS[e.kind].name, ELEC_KINDS[e.kind].short, isCeiling(e) ? loc.height : e.y, isCeiling(e) ? `${loc.fromLeft} / ${loc.fromTop} (von links / oben)` : loc.fromLeft, e.group || '', e.note || ''].map(q).join(';'));
}
return `\ufeff${lines.join('\r\n')}\r\n`;
}

export function drawSymbol(ctx, kind, r) {
const circ = (x, y, rad, fill) => { ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); if (fill) ctx.fill(); ctx.stroke(); };
const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
const half = (fillStyle) => { // Kreis, untere Hälfte (zur Wand) gefüllt, Strich an der Wandseite: Steckdose
const keep = ctx.fillStyle; circ(0, 0, r, false);
ctx.fillStyle = fillStyle; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = keep;
};
const dark = ctx.strokeStyle;
const socket = (n) => {
ctx.save(); ctx.translate(0, -r); half(dark);
for (let i = 0; i < n; i++) {
const x = n === 1 ? 0 : (i - (n - 1) / 2) * r * 0.85;
const y0 = -Math.sqrt(Math.max(0, r * r - x * x));
ctx.lineWidth *= 1.25; line(x, y0, x, y0 - r * 0.85); ctx.lineWidth /= 1.25;
}
ctx.restore();
};
switch (kind) {
case 'socket': socket(1); break;
case 'socket2': socket(2); break;
case 'socket3': socket(3); break;
case 'socketWork': socket(1); line(-r * 1.3, 0, r * 1.3, 0); break;
case 'socketDrehstrom': socket(3); ctx.save(); ctx.translate(0, -r); ctx.font = `700 ${r}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = dark; ctx.fillText('3~', 0, -r * 1.6); ctx.restore(); break;
case 'switch': case 'switchChange': case 'switchSeries': case 'dimmer':
circ(0, -r * 0.2, r * 0.7, true);
line(r * 0.5, -r * 0.7, r * 1.4, -r * 1.6);
if (kind === 'switchChange') line(-r * 0.5, -r * 0.7, -r * 1.4, -r * 1.6);
if (kind === 'switchSeries') line(r * 0.2, -r * 0.85, r * 0.9, -r * 1.8);
if (kind === 'dimmer') { ctx.beginPath(); ctx.moveTo(r * 0.3, -r * 1.9); ctx.lineTo(r * 1.5, -r * 1.9); ctx.lineTo(r * 1.5, -r * 0.9); ctx.closePath(); ctx.stroke(); }
break;
case 'lampWall': circ(0, -r * 0.6, r * 0.8, false); line(-r * 0.56, -r * 1.16, r * 0.56, -r * 0.04); line(-r * 0.56, -r * 0.04, r * 0.56, -r * 1.16); line(-r, r * 0.3, r, r * 0.3); break;
case 'lampCeiling': circ(0, 0, r, false); line(-r * 0.7, -r * 0.7, r * 0.7, r * 0.7); line(-r * 0.7, r * 0.7, r * 0.7, -r * 0.7); break;
case 'data': ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-r, -r * 1.7); ctx.lineTo(r, -r * 1.7); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
case 'tv': ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-r, -r * 1.7); ctx.lineTo(r, -r * 1.7); ctx.closePath(); ctx.stroke(); line(0, -r * 0.3, 0, -r * 1.2); break;
case 'junction': circ(0, -r * 0.5, r * 0.6, true); break;
default: circ(0, 0, r, true);
}
}

export function drawElec(ctx, p, e, S, r, opts = {}) {
const pl = elecPlace(p, e);
const base = S(pl);
const col = opts.color || '#b45309';
ctx.save();
ctx.translate(base.x, base.y);
if (!isCeiling(e)) ctx.rotate(Math.atan2(pl.n.x, -pl.n.y));
const lift = opts.lift || 0;
const out = isCeiling(e) ? 0 : 1 + lift * r;
ctx.translate(0, -out);
ctx.lineWidth = opts.sel ? 2.4 : Math.max(1.2, r * 0.18);
ctx.strokeStyle = opts.sel ? '#2f6fed' : col;
ctx.fillStyle = opts.sel ? '#dbe7ff' : '#fff7ea';
ctx.lineJoin = 'round'; ctx.lineCap = 'round';
drawSymbol(ctx, e.kind, r);
ctx.restore();
if (opts.label) {
ctx.save();
ctx.fillStyle = opts.sel ? '#2f6fed' : '#7c2d12';
ctx.font = `600 ${Math.max(9, Math.round(r * 1.5))}px system-ui, sans-serif`;
ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
if (opts.stacked) {   // im Stapel steht die Nummer neben dem Symbol, sonst läge sie auf dem nächsten
const c = symbolCenter(p, e, S, r, lift);
ctx.fillText(opts.label, c.x + pl.u.x * r * 2.3, c.y + pl.u.y * r * 2.3);
} else {
const d = r * 3.7;
const n = isCeiling(e) ? { x: 0, y: 0.75 } : pl.n;
ctx.fillText(opts.label, base.x + n.x * d, base.y + n.y * d);
}
ctx.restore();
}
return base;
}

export const ZONES = { low: [15, 45], mid: [100, 130], topBelow: [15, 45] };
export const ROOM_TYPES = {
wohnen: 'Wohnzimmer', essen: 'Essplatz', kueche: 'Küche', eltern: 'Schlafzimmer (Eltern)', kind: 'Kinderzimmer', buero: 'Büro / Hausarbeitsraum',
bad: 'Bad', wc: 'WC', flur: 'Flur / Diele', abstell: 'Abstellraum / Keller', hobby: 'Hobbyraum', aussen: 'Terrasse / Balkon', none: 'Keine Prüfung',
};
export const AW_TABLE = {
wohnen: [[3, 1, 1, 0], [7, 2, 1, 2], [9, 3, 1, 2]],
essen: [[1, 1, 0, 0], [1, 1, 0, 0], [1, 1, 1, 0]],
kueche: [[5, 2, 0, 0], [7, 3, 0, 0], [8, 3, 1, 0]],
eltern: [[5, 2, 1, 0], [9, 3, 1, 0], [9, 4, 1, 1]],
kind: [[3, 1, 1, 0], [5, 2, 1, 0], [7, 3, 1, 1]],
buero: [[4, 1, 0, 0], [7, 2, 0, 0], [9, 3, 1, 1]],
bad: [[3, 2, 0, 0], [4, 3, 0, 0], [5, 3, 0, 0]],
wc: [[1, 1, 0, 0], [2, 1, 0, 0], [2, 2, 0, 0]],
flur: [[1, 1, 0, 0], [2, 2, 1, 0], [3, 3, 1, 0]],
abstell: [[1, 1, 0, 0], [2, 1, 0, 0], [2, 1, 0, 0]],
hobby: [[3, 1, 0, 0], [5, 2, 0, 0], [7, 2, 0, 0]],
aussen: [[1, 1, 0, 0], [2, 1, 0, 0], [3, 2, 0, 0]],
};
const GUESS = [[/wc|toilette|gäste/i, 'wc'], [/bad|dusch/i, 'bad'], [/küche|kueche|koch/i, 'kueche'], [/ess/i, 'essen'], [/wohn/i, 'wohnen'], [/eltern|schlaf/i, 'eltern'], [/kind/i, 'kind'], [/büro|buero|arbeit|hauswirt|hausarbeit|hwr/i, 'buero'], [/flur|diele|gang/i, 'flur'], [/abstell|keller|speicher|technik/i, 'abstell'], [/hobby/i, 'hobby'], [/terrasse|balkon|loggia/i, 'aussen']];
export const roomType = (room) => room.elecType || GUESS.find(([re]) => re.test(room.name || ''))?.[1] || 'none';

export function roomCounts(p, derived) {
const out = {};
for (const d of Object.values(derived.rooms)) out[d.room.id] = { sockets: 0, lights: 0, data: 0, tv: 0 };
for (const { e, loc } of elecList(p, derived)) {
const c = out[loc.roomId]; if (!c) continue;
if (e.kind === 'socket' || e.kind === 'socketWork') c.sockets += 1;
else if (e.kind === 'socket2') c.sockets += 2;
else if (e.kind === 'socket3') c.sockets += 3;
else if (isLamp(e)) c.lights += 1;
else if (e.kind === 'data') c.data += 1;
else if (e.kind === 'tv') c.tv += 1;
}
return out;
}

export function equipmentCheck(p, derived, aw = p.meta?.aw || 2) {
const counts = roomCounts(p, derived);
const res = [];
for (const d of Object.values(derived.rooms)) {
const type = roomType(d.room);
const need = AW_TABLE[type]?.[aw - 1];
if (!need) continue;
const ids = partsOf(p, derived, d.room.id).filter((q) => roomType(q.room) === type).map((q) => q.room.id); if (ids[0] !== d.room.id) continue;
const c = ids.reduce((s, id) => { for (const k in s) s[k] += counts[id][k]; return s; }, { sockets: 0, lights: 0, data: 0, tv: 0 });
const rows = [['Steckdosen', c.sockets, need[0]], ['Lichtauslässe', c.lights, need[1]], ['Telefon/LAN', c.data, need[2]], ['Antenne/TV', c.tv, need[3]]]
.filter((r) => r[2] > 0).map(([label, have, n]) => ({ label, have, need: n, ok: have >= n }));
res.push({ roomId: d.room.id, ids, name: d.room.name, type, rows });
}
return res;
}

export function elecWarnings(p, derived) {
const out = [];
const inR = (v, [a, b]) => v >= a && v <= b;
for (const { e, loc, no } of elecList(p, derived)) {
const k = ELEC_KINDS[e.kind];
if (isCeiling(e) || e.kind === 'socketWork' || e.kind === 'junction' || e.kind === 'lampWall') continue;
if (k.cat === 'Schalter' || k.cat === 'Steckdosen' || e.kind === 'data' || e.kind === 'tv') {
const ok = inR(e.y, ZONES.low) || inR(e.y, ZONES.mid);
if (!ok) out.push({ id: e.id, no, text: `Nr. ${no} ${k.name} (${loc.room}): Höhe ${e.y} cm liegt außerhalb der Zonen 15–45 cm und 100–130 cm (DIN 18015-3). Vorzugshöhen: 30 cm, Schalter 105 cm.` });
}
}
return out;
}

export function drawPaletteIcon(ctx, kind, w, h) {
const ink = '#9a3412';
ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ink; ctx.fillStyle = '#fff7ea'; ctx.lineWidth = Math.max(2, h * 0.05);
const rr = (x, y, ww, hh, rad) => { ctx.beginPath(); ctx.moveTo(x + rad, y); ctx.arcTo(x + ww, y, x + ww, y + hh, rad); ctx.arcTo(x + ww, y + hh, x, y + hh, rad); ctx.arcTo(x, y + hh, x, y, rad); ctx.arcTo(x, y, x + ww, y, rad); ctx.closePath(); };
const dot = (x, y, rad) => { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff7ea'; };
const n = { socket: 1, socketWork: 1, socket2: 2, socket3: 3 }[kind];
const cy = h / 2;
if (n) {
const cell = Math.min(h * 0.78, (w - 8) / n); const pw = cell * n + 4; const ph = cell + 4;
rr((w - pw) / 2, cy - ph / 2 - (kind === 'socketWork' ? h * 0.06 : 0), pw, ph, 5); ctx.fill(); ctx.stroke();
for (let i = 0; i < n; i++) {
const x = (w - pw) / 2 + 2 + cell * (i + 0.5);
const y = cy - (kind === 'socketWork' ? h * 0.06 : 0);
ctx.beginPath(); ctx.arc(x, y, cell * 0.36, 0, Math.PI * 2); ctx.stroke();
dot(x - cell * 0.13, y, cell * 0.06); dot(x + cell * 0.13, y, cell * 0.06);
}
if (kind === 'socketWork') { ctx.beginPath(); ctx.moveTo(w * 0.1, h * 0.93); ctx.lineTo(w * 0.9, h * 0.93); ctx.stroke(); }
} else if (kind === 'socketDrehstrom') {
const rad = h * 0.4; ctx.beginPath(); ctx.arc(w / 2, cy, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; dot(w / 2 + Math.cos(a) * rad * 0.55, cy + Math.sin(a) * rad * 0.55, rad * 0.1); }
ctx.fillStyle = ink; ctx.font = `700 ${h * 0.24}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('400V', w / 2, h - 1);
} else if (['switch', 'switchChange', 'switchSeries', 'dimmer'].includes(kind)) {
const pw = kind === 'switchSeries' ? h * 0.8 : h * 0.62; const ph = h * 0.8;
rr((w - pw) / 2, cy - ph / 2, pw, ph, 5); ctx.fill(); ctx.stroke();
if (kind === 'dimmer') { ctx.beginPath(); ctx.arc(w / 2, cy, ph * 0.26, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(w / 2, cy); ctx.lineTo(w / 2, cy - ph * 0.26); ctx.stroke(); }
else if (kind === 'switchSeries') { rr(w / 2 - pw * 0.4, cy - ph * 0.36, pw * 0.36, ph * 0.72, 3); ctx.stroke(); rr(w / 2 + pw * 0.04, cy - ph * 0.36, pw * 0.36, ph * 0.72, 3); ctx.stroke(); }
else { rr(w / 2 - pw * 0.28, cy - ph * 0.3, pw * 0.56, ph * 0.6, 3); ctx.stroke(); if (kind === 'switchChange') { ctx.beginPath(); ctx.moveTo(w / 2 - pw * 0.28, cy); ctx.lineTo(w / 2 + pw * 0.28, cy); ctx.stroke(); } }
} else {
ctx.translate(w / 2, h * (ELEC_KINDS[kind]?.ceiling ? 0.5 : 0.72)); drawSymbol(ctx, kind, h * 0.3);
}
ctx.restore();
}
