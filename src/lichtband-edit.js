import { roomAt } from './rooms.js';
import { dist, bounds, fmtCm } from './geom2d.js';
import { STRIP, STRIP_PROBLEMS, LEG_MIN, addStrip, legs, stripQuads, stripDist, stripProblem, stripGaps, limit, setLegLen, setGap, removePoint, snapStart, snapNext, snapStrip, nearWall, dragPoint, dragLeg, dragStrip, moveStrip, besideStrip, drawStrip, stripFill } from './lichtband.js';

export const BAND_HINTS = {
tool: 'Lichtband: Punkte an der Decke anklicken, im Plan oder in 3D. Fertig: Doppelklick, Enter oder Klick auf den letzten Punkt; Klick auf den ersten schließt den Ring. Zahl + Enter setzt die Länge, Rücktaste nimmt einen Punkt zurück, Esc bricht ab, Alt: ohne Einrasten.',
paste: 'Kopie des Lichtbands: in einen Raum klicken, auch mehrmals (Alt: ohne Einrasten). Esc beendet.',
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const isPaste = (ed) => ed.tool === 'paste' && ed.clip?.kind === 'band';
export const placing = (ed) => ed.tool === 'band' || isPaste(ed);
const get = (ed, id) => ed.p.strips[id];
const tolOf = (ed, in3d) => (in3d ? 8 : Math.min(40, 10 / ed.view.s));
const styleOf = (ed) => { const s = ed.band?.ext && get(ed, ed.band.ext); return s ? { w: s.w, lm: s.lm, kelvin: s.kelvin } : STRIP; };

export function preview(ed, raw, { alt = false, in3d = false } = {}) {
const { p, d } = ed; const tol = tolOf(ed, in3d); const judge = (g) => { const bad = stripProblem(p, d, g.s); return { ...g, ok: !bad, note: STRIP_PROBLEMS[bad] || '' }; };
if (isPaste(ed)) {
const { kind, ...props } = ed.clip; void kind; const mid = (q) => { const b = bounds(q); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; };
const c = mid(props.pts); const to = (P) => moveStrip({ id: null, ...props }, P.x - c.x, P.y - c.y); const s = to(raw); if (alt) return judge({ kind: 'paste', s });
const room = d.rooms[roomAt(d, raw)]; if (stripProblem(p, d, s) !== 'wall' || !room) return judge({ kind: 'paste', s: snapStrip(p, d, s) });
const m = mid(room.inner); const base = to(m); return judge({ kind: 'paste', s: stripProblem(p, d, base) === 'wall' ? s : dragStrip(p, d, base, raw.x - m.x, raw.y - m.y) });   // zu nah an der Wand: von der Raummitte aus bis an die Wand
}
const style = styleOf(ed); const pts = ed.band?.pts || [];
if (!pts.length) { const P = snapStart(p, d, raw, style.w, alt); return P && judge({ kind: 'start', next: P, s: { ...style, pts: [P, { x: P.x + 0.01, y: P.y }] } }); }
const last = pts.at(-1); const near = (P) => dist(raw, P) < tol; const typed = Number(ed.band.typed) || null; const rest = { ...style, pts };
if (!typed && near(last)) return { kind: pts.length > 1 ? 'done' : 'wait', s: rest, ok: true };
if (!typed && pts.length > 2 && near(pts[0])) return judge({ kind: 'close', s: { ...rest, closed: true } });
const prev = pts.length > 1 ? legs(rest).at(-1).u : null;
const next = snapNext(p, d, last, raw, { w: style.w, tol, alt, first: pts.length > 1 ? pts[0] : null, prev, len: typed && Math.max(LEG_MIN, typed) });
if (dist(next, last) + style.w < LEG_MIN - 0.01) return { kind: 'wait', s: rest, ok: true };
return judge({ kind: 'leg', next: { x: next.x, y: next.y }, s: { ...style, pts: [...pts, { x: next.x, y: next.y }] } });
}
export function hover(ed, raw, opts = {}) { ed.bandGhost = raw && placing(ed) ? { raw, opts, ...preview(ed, raw, opts) } : null; ed.dirty = true; return ed.bandGhost; }
const refresh = (ed) => { ed.bandGhost = null; ed.dirty = true; ed.hooks.onTurn?.(); };   // 3D zeichnet die Vorschau an derselben Stelle neu

export function click(ed, raw, opts = {}) {
const g = preview(ed, raw, opts); if (!g) { if (ed.tool === 'band' && !ed.band?.pts.length) ed.hooks.toast?.('Bitte in einen Raum klicken.'); return; }
if (!g.ok) { ed.hooks.toast?.(g.note); return; }
if (g.kind === 'paste') { ed.store.apply((p) => { const { id, pts, ...props } = g.s; void id; addStrip(p, pts, props); }); ed.dirty = true; return; }
if (g.kind === 'start') ed.band = { pts: [g.next], typed: '' };
else if (g.kind === 'leg') ed.band = { ...ed.band, pts: [...ed.band.pts, g.next], typed: '' };
else if (g.kind === 'done') { finish(ed); return; } else if (g.kind === 'close') { finish(ed, true); return; }
ed.bandGhost = null; ed.dirty = true;
}
export function finish(ed, closed = false) {
const b = ed.band; if (!b || b.pts.length < 2) return false; let id = b.ext;
if (id && !get(ed, id)) id = null;
ed.store.apply((p) => { if (id) { p.strips[id].pts = clone(b.pts); if (closed) p.strips[id].closed = true; } else id = addStrip(p, b.pts, { ...styleOf(ed), ...(closed ? { closed: true } : {}) }); });
ed.setTool('select'); ed.select({ type: 'band', id }); return true;
}
export function extend(ed, id, start = false) {
const s = get(ed, id); if (!s || s.closed) return; const pts = clone(s.pts); if (start) pts.reverse();
ed.setTool('band'); ed.band = { pts, typed: '', ext: id, keep: pts.length }; ed.dirty = true;
}
export function key(ed, e) {
const k = e.key; const b = ed.band; const mod = e.ctrlKey || e.metaKey;
if (ed.tool === 'band' && b?.pts.length) {
if (mod && k.toLowerCase() !== 'z') return false;
const back = () => { if (b.pts.length > (b.keep || 1)) b.pts.pop(); else if (!b.ext) ed.band = null; };
if (mod) { if (!e.shiftKey) back(); } else if (/^[0-9]$/.test(k)) b.typed += k;
else if (k === 'Backspace') { if (b.typed) b.typed = b.typed.slice(0, -1); else back(); } else if (k === 'Enter') { const g = ed.bandGhost; if (!b.typed) finish(ed); else if (g) click(ed, g.raw, g.opts); } else if (k === 'Escape') { ed.band = null; if (b.ext) { ed.setTool('select'); ed.select({ type: 'band', id: b.ext }); } } else return false;
e.preventDefault(); const g = ed.bandGhost; refresh(ed); if (g && placing(ed)) hover(ed, g.raw, g.opts); return true;
}
if (ed.sel?.type === 'band' && ed.sel.at !== undefined && (k === 'Delete' || k === 'Backspace') && !mod) return dropPoint(ed);
return false;
}
export function dropPoint(ed) {
const { id, at } = ed.sel; const s = get(ed, id); const q = s && removePoint(s, at); if (!q) return false;
ed.store.apply((p) => { p.strips[id] = q; }); ed.select({ type: 'band', id }); return true;
}

export function put(ed, id, s, coalesce = null) { if (s && JSON.stringify(s.pts) + s.w !== JSON.stringify(get(ed, id).pts) + get(ed, id).w) ed.store.apply((p) => { p.strips[id] = { ...p.strips[id], pts: clone(s.pts), w: s.w }; }, coalesce); ed.dirty = true; }
export function applyGap(ed, g, v) {
const s = get(ed, g.id); if (!s) return;
const r = limit(ed.p, ed.d, s, (k) => (g.kind === 'bandlen' ? setLegLen(s, g.i, g.len + (v - g.len) * k) : setGap(s, g, g.len + (v - g.len) * k)));
if (!r.full) ed.hooks.toast?.('So weit geht es nicht, das Band endet an der letzten möglichen Stelle.');
put(ed, g.id, r.s);
}
export function beginDrag(ed, id, raw) { ed.drag = { kind: 'band', id, start: raw, from: clone(get(ed, id)), moved: false }; }
export function startHandle(ed, h, raw) {
const { id } = ed.sel; if (h.kind === 'bandplus') { extend(ed, id, h.start); return; }
ed.select({ type: 'band', id, ...(h.kind === 'bandpt' ? { at: h.i } : {}) }); ed.drag = { kind: h.kind, id, i: h.i, start: raw, from: clone(get(ed, id)), moved: false };
}
export function dragStep(ed, d, raw, alt) {
const { p } = ed; if (!get(ed, d.id)) { ed.drag = null; return; }
if (!d.moved && dist(raw, d.start) < (d.in3d ? 2 : 4 / ed.view.s)) return;   // Zittern beim Anklicken verschiebt nichts
d.moved = true; const s = d.from; const dx = raw.x - d.start.x; const dy = raw.y - d.start.y; let q;
if (d.kind === 'bandpt') { const P = s.pts[d.i]; q = dragPoint(p, ed.d, s, d.i, { x: P.x + dx, y: P.y + dy }, { alt, tol: tolOf(ed, d.in3d) }); } else if (d.kind === 'bandleg') { const l = legs(s)[d.i]; q = dragLeg(p, ed.d, s, d.i, -dx * l.u.y + dy * l.u.x, alt); } else {
const here = ed.d.rooms[roomAt(ed.d, d.start)]; const to = roomAt(ed.d, raw); const hold = alt ? 0 : d.in3d ? 5 : 6 / ed.view.s;   // fast gerade gezogen: bleibt in der Spur
q = dragStrip(p, ed.d, s, Math.abs(dx) < hold && Math.abs(dy) > Math.abs(dx) ? 0 : dx, Math.abs(dy) < hold && Math.abs(dx) > Math.abs(dy) ? 0 : dy, { alt, same: !to || !here || here.open.includes(to) });
}
put(ed, d.id, q, `band-${d.id}`);
}
export function copy(ed) { const s = get(ed, ed.sel.id); if (!s) return false; const { id, ...rest } = clone(s); void id; ed.clip = { kind: 'band', ...rest }; return true; }
export function duplicate(ed) { const s = get(ed, ed.sel.id); if (!s) return; const { id: _, pts, ...rest } = besideStrip(ed.p, ed.d, s); void _; let id; ed.store.apply((p) => { id = addStrip(p, pts, rest); }); ed.select({ type: 'band', id }); }
export const problemText = (ed, s) => STRIP_PROBLEMS[stripProblem(ed.p, ed.d, s)] || '';

export function hit(ed, raw) { let best = null; for (const s of Object.values(ed.p.strips)) { const d = stripDist(s, raw) - s.w / 2; if (d < 5 / ed.view.s && (!best || d < best.d)) best = { d, id: s.id }; } return best?.id || null; }
export function handles(ed, id) {
const s = get(ed, id); if (!s) return []; const ls = legs(s); const px = 1 / ed.view.s;
const out = s.pts.map((q, i) => ({ kind: 'bandpt', i, x: q.x, y: q.y, cursor: 'move', on: ed.sel.at === i }));
for (const l of ls) if (l.len > 60 * px) out.push({ kind: 'bandleg', i: l.i, x: (l.A.x + l.B.x) / 2, y: (l.A.y + l.B.y) / 2, cursor: Math.abs(l.u.x) > 0.7 ? 'ns-resize' : 'ew-resize', sq: true });
if (!s.closed) for (const [l, P, k, start] of [[ls[0], s.pts[0], -1, true], [ls.at(-1), s.pts.at(-1), 1, false]]) out.push({ kind: 'bandplus', start, plus: true, x: P.x + l.u.x * k * 24 * px, y: P.y + l.u.y * k * 24 * px, cursor: 'copy' });
return out;
}

const RED = '#d92d20'; const BLUE = '#2f6fed';
export function drawAll(ed) {
for (const s of Object.values(ed.p.strips)) {
if (ed.band?.ext === s.id) continue;   // wird gerade verlängert: die Vorschau zeigt es
const sel = ed.sel?.type === 'band' && ed.sel.id === s.id; const bad = !ed.elecView && stripProblem(ed.p, ed.d, s);
drawStrip(ed.ctx, s, (P) => ed.toScreen(P), ed.view.s, { line: bad ? RED : sel ? '#3b6ef6' : '#8a6a12', fill: bad ? '#f7c9c5' : stripFill(s), width: sel || bad ? 2 : 1.2 });
}
}
function pill(ed, txt, x, y, color) {
const { ctx } = ed; ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(txt).width + 14; const r = { x: x - w / 2, y: y - 10, w, h: 20 };
ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 10); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(txt, x, y + 0.5); return r;
}
function lenPill(ed, s, l, gaps, color, txt = fmtCm(l.len + s.w)) {
const n = { x: -l.u.y, y: l.u.x }; const g = gaps.find((q) => q.at === 'side' && q.i === l.i); const k = g && g.dir.x * n.x + g.dir.y * n.y > 0 ? -1 : 1; const M = ed.toScreen({ x: (l.A.x + l.B.x) / 2, y: (l.A.y + l.B.y) / 2 });
ed.ctx.font = '600 12px system-ui, sans-serif'; const off = 14 + (Math.abs(n.x) * (ed.ctx.measureText(txt).width + 14) + Math.abs(n.y) * 20) / 2; return pill(ed, txt, M.x + n.x * k * off, M.y + n.y * k * off, color);
}
export function drawGhost(ed) {
if (!placing(ed)) return; const g = ed.bandGhost; const { ctx } = ed; const S = (P) => ed.toScreen(P); const s = g?.s || (ed.band && { ...styleOf(ed), pts: ed.band.pts }); if (!s) return;
const color = g?.s && !g.ok ? RED : BLUE;
if (g?.kind !== 'start' && s.pts.length > 1) drawStrip(ctx, s, S, ed.view.s, { line: color, fill: color === RED ? '#f7c9c5' : '#fff1c4', width: 2 });
ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.fillStyle = '#fff';
s.pts.slice(0, g?.kind === 'start' ? 1 : undefined).forEach((q, i, all) => { const a = S(q); const big = (g?.kind === 'close' && i === 0) || (g?.kind === 'done' && i === all.length - 1); ctx.beginPath(); ctx.arc(a.x, a.y, big ? 8 : 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
if (!g?.s) return;
if (g.kind === 'leg') lenPill(ed, s, legs(s).at(-1), gaps(ed), color, ed.band.typed ? `${ed.band.typed} cm` : undefined);
const tip = !g.ok ? g.note : g.kind === 'done' ? 'Fertig' : g.kind === 'close' ? 'Ring schließen' : ''; if (tip) { const a = S(g.raw); pill(ed, tip, a.x, a.y - 30, g.ok ? '#15803d' : RED); }
}
export function gaps(ed) {
const { p, d } = ed; const g = ed.bandGhost;
if (placing(ed)) {
if (!g?.ok || !g.s) return [];
if (g.kind === 'start') { const u = nearWall(d, g.next)?.u || { x: 1, y: 0 }; const all = stripGaps(p, d, { ...g.s, pts: [g.next, { x: g.next.x + u.x * 0.01, y: g.next.y + u.y * 0.01 }] }).sort((a, b) => a.len - b.len); return ['side', 'end'].map((k) => all.find((q) => q.at === k)).filter(Boolean); }
if (g.kind === 'leg') { const n = g.s.pts.length; const one = stripGaps(p, d, { ...g.s, pts: g.s.pts.slice(-2) }); return [one.find((q) => q.at === 'side'), one.find((q) => q.at === 'end' && q.i === 1)].filter(Boolean).map((q) => ({ ...q, i: q.at === 'end' ? n - 1 : n - 2 })); }
return g.kind === 'paste' ? stripGaps(p, d, g.s) : [];
}
const id = ed.drag ? (/^band/.test(ed.drag.kind) ? ed.drag.id : null) : ed.tool === 'select' && ed.sel?.type === 'band' ? ed.sel.id : null; const s = id && get(ed, id); return s ? stripGaps(p, d, s) : null;
}
export function drawLengths(ed) {
if (ed.sel?.type !== 'band' || ed.tool !== 'select' || !get(ed, ed.sel.id)) return; const s = get(ed, ed.sel.id); const gs = stripGaps(ed.p, ed.d, s);
for (const l of legs(s)) { if (l.len * ed.view.s < 40) continue; ed.gapPills.push({ ...lenPill(ed, s, l, gs, '#3b6ef6'), gap: { kind: 'bandlen', id: s.id, i: l.i, len: l.len + s.w }, text: l.len + s.w }); }
}
export const boxPoints = (ed, id) => (get(ed, id) ? stripQuads(get(ed, id)).flat() : []);
