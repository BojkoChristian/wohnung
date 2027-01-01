import { kamine, drawKamin } from './kamin.js';
import { drawStuetzen } from './stuetze.js';
import { wallLen, openingType } from './model.js';
import { sashLines } from './openings.js';
import { nischenPlan } from './nische.js';
import { leibungPlan, planTrichter } from './leibung-plan.js';
import { dividerLine } from './dividers.js';
import { drawOpeningLabels } from './opening-labels.js';
import { drawStrip, stripLen, stripWatt, stripSum, stripRooms, fmtM, STRIP_NAME } from './lichtband.js';
import { ELEC_KINDS, ELEC_CATS, drawElec, elecList, elecLinks, elecStacks, symbolCenter, elecSummary, drawSymbol, isCeiling, equipmentCheck, elecWarnings, ROOM_TYPES } from './elec.js';

export const SHEET = { w: 4200, h: 2970 };   // A3 quer, ca. 254 dpi
const INK = '#1f2328'; const MUTE = '#5b626b';

function frame(ctx, W, H, title, sub, page, pages) {
ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(40, 40, W - 80, H - 80);
ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
ctx.font = '700 64px system-ui, sans-serif'; ctx.fillText(title, 90, 135);
ctx.font = '36px system-ui, sans-serif'; ctx.fillStyle = MUTE; ctx.fillText(sub, 90, 190);
ctx.textAlign = 'right'; ctx.fillText(`Seite ${page} von ${pages}`, W - 90, 135);
ctx.fillText(new Date().toLocaleDateString('de-DE'), W - 90, 190);
ctx.beginPath(); ctx.moveTo(40, 215); ctx.lineTo(W - 40, 215); ctx.strokeStyle = INK; ctx.stroke();
ctx.textAlign = 'left';
}

export const opening = (ctx, p, o, S, sc, derived = null) => {
const w = p.walls[o.wallId]; if (!w) return;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w);
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len; const th = w.thick / 2 + 0.5;
const pt = (t, off) => S({ x: A.x + ux * t + -uy * off, y: A.y + uy * t + ux * off });
if (o.kind === 'niche') { ctx.strokeStyle = INK; ctx.lineWidth = 3; nischenPlan(ctx, w, o, pt, '#fff', [14, 10]); return; }
const g = planTrichter(p, o, derived); if (g) { leibungPlan(ctx, g, S, { fill: '#fff', strich: INK, breite: 3 }); return; }
const t0 = o.pos; const t1 = o.pos + o.width;
const q = [pt(t0, th), pt(t1, th), pt(t1, -th), pt(t0, -th)];
ctx.beginPath(); q.forEach((a, i) => (i ? ctx.lineTo(a.x, a.y) : ctx.moveTo(a.x, a.y))); ctx.closePath();
ctx.fillStyle = '#fff'; ctx.fill();
ctx.strokeStyle = INK; ctx.lineWidth = 3;
const line = (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
line(pt(t0, th), pt(t0, -th)); line(pt(t1, th), pt(t1, -th));
if (o.kind === 'window') { line(pt(t0, th * 0.5), pt(t1, th * 0.5)); line(pt(t0, -th * 0.5), pt(t1, -th * 0.5)); }
for (const l of sashLines(o)) { ctx.lineWidth = l.bold ? 6 : 3; line(pt(t0 + l.t0, th * l.off0), pt(t0 + l.t1, th * l.off1)); }
if (openingType(o) === 'slide') {
const m = (t0 + t1) / 2; const lap = Math.min(5, o.width / 8);
line(pt(t0, th), pt(t1, th)); line(pt(t0, -th), pt(t1, -th));
ctx.lineWidth = 6; line(pt(t0, th * 0.35), pt(m + lap, th * 0.35)); line(pt(m - lap, -th * 0.35), pt(t1, -th * 0.35));
} else if (o.kind === 'door') {
const hinge = o.hinge ? t1 : t0; const sw = o.swing >= 0 ? 1 : -1;
const h = pt(hinge, 0); const e = pt(hinge, sw * o.width); const far = pt(o.hinge ? t0 : t1, 0);
ctx.lineWidth = 2; line(h, e);
const a0 = Math.atan2(far.y - h.y, far.x - h.x); const a1 = Math.atan2(e.y - h.y, e.x - h.x);
let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.arc(h.x, h.y, o.width * sc, a0, a0 + da, da < 0); ctx.stroke(); ctx.setLineDash([]);
}
};

function planPage(p, derived, rows, title, pages) {
const { w: W, h: H } = SHEET;
const c = document.createElement('canvas'); c.width = W; c.height = H;
const ctx = c.getContext('2d');
frame(ctx, W, H, title, 'Installationsplan Elektro, Maße in cm, Höhen über Fertigfußboden', 1, pages);
const area = { x: 90, y: 250, w: W - 90 - 1000, h: H - 250 - 120 };
const ns = Object.values(p.nodes);
if (!ns.length) { ctx.fillStyle = MUTE; ctx.font = '48px system-ui'; ctx.fillText('Noch keine Wände im Projekt.', 120, 400); return c; }
const xs = ns.map((n) => n.x); const ys = ns.map((n) => n.y);
const pad = 40;
const x0 = Math.min(...xs) - pad; const x1 = Math.max(...xs) + pad; const y0 = Math.min(...ys) - pad; const y1 = Math.max(...ys) + pad;
const sc = Math.min(area.w / (x1 - x0), area.h / (y1 - y0));
const ox = area.x + (area.w - (x1 - x0) * sc) / 2 - x0 * sc; const oy = area.y + (area.h - (y1 - y0) * sc) / 2 - y0 * sc;
const S = (P) => ({ x: ox + P.x * sc, y: oy + P.y * sc });
const fills = ['#eef3f9', '#f9f3e8', '#edf5ec', '#f8eef2', '#efeef8', '#f6f4e6'];
let i = 0;
for (const d of Object.values(derived.rooms)) {
ctx.beginPath(); d.inner.forEach((q, k) => { const a = S(q); k ? ctx.lineTo(a.x, a.y) : ctx.moveTo(a.x, a.y); }); ctx.closePath();
ctx.fillStyle = fills[i++ % fills.length]; ctx.fill();
}
ctx.lineCap = 'square'; ctx.strokeStyle = '#2e3440';
for (const w of Object.values(p.walls)) {
const A = S(p.nodes[w.a]); const B = S(p.nodes[w.b]);
if (w.hidden) { dividerLine(ctx, A, B); continue; }
ctx.lineWidth = Math.max(4, w.thick * sc);
ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
}
ctx.lineCap = 'butt';
for (const it of kamine(p)) { const a = S(it); ctx.save(); ctx.translate(a.x, a.y); ctx.rotate((it.rot * Math.PI) / 180); drawKamin(ctx, it, sc); ctx.restore(); }
drawStuetzen(ctx, p, S, sc);
for (const o of Object.values(p.openings)) opening(ctx, p, o, S, sc, derived);
const taken = [];   // Beschriftungen, denen die Fenstermaße ausweichen
for (const d of Object.values(derived.rooms)) {
let cx = 0; let cy = 0; for (const q of d.inner) { cx += q.x / d.inner.length; cy += q.y / d.inner.length; }
const a = S({ x: cx, y: cy });
ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK;
ctx.font = '700 44px system-ui, sans-serif'; ctx.fillText(d.room.name, a.x, a.y - 24);
ctx.font = '36px system-ui, sans-serif'; ctx.fillStyle = MUTE; ctx.fillText(`${d.area.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`, a.x, a.y + 26);
taken.push({ x: a.x, y: a.y, hw: Math.max(90, d.room.name.length * 13), hh: 50 });
d.faces.forEach(([q, r], k) => {
if (p.walls[d.loop[k].wid].hidden) return;
const m = { x: (q.x + r.x) / 2, y: (q.y + r.y) / 2 };
const L = Math.hypot(r.x - q.x, r.y - q.y) || 1;
const inward = { x: -(r.y - q.y) / L, y: (r.x - q.x) / L };   // Raum liegt links der Laufrichtung (Innenfläche positiv)
const tp = S({ x: m.x + inward.x * 28, y: m.y + inward.y * 28 });
ctx.beginPath(); ctx.arc(tp.x, tp.y, 20, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = MUTE; ctx.lineWidth = 2; ctx.stroke();
ctx.fillStyle = MUTE; ctx.font = '600 22px system-ui, sans-serif'; ctx.fillText(String(k + 1), tp.x, tp.y + 1);
taken.push({ x: tp.x, y: tp.y, hw: 22, hh: 22 });
});
}
for (const s of Object.values(p.strips || {})) {
drawStrip(ctx, s, S, sc, { line: '#9a3412', width: 3, min: 14 });
const a = S(s.pts[0]); const b = S(s.pts[1]); const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; let ang = Math.atan2(b.y - a.y, b.x - a.x); if (Math.abs(ang) > Math.PI / 2 + 0.01) ang += Math.PI;
const txt = `${fmtM(Math.round(stripLen(s)) / 100)}, ca. ${Math.round(stripWatt(s))} W`; ctx.font = '600 26px system-ui, sans-serif'; const x = (a.x + b.x) / 2; const y = (a.y + b.y) / 2; if (ctx.measureText(txt).width > L) continue;
ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#9a3412'; ctx.fillText(txt, 0, 28); ctx.restore(); taken.push({ x, y, hw: L / 2, hh: 40, ang });
}
ctx.setLineDash([16, 10]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(180,83,9,.75)';
const r = Math.max(18, Math.min(26, sc * 8));
const stacks = elecStacks(p);
for (const [a, b] of elecLinks(p)) {
const a1 = symbolCenter(p, p.elec[a], S, r, stacks.get(a)?.lift); const b1 = symbolCenter(p, p.elec[b], S, r, stacks.get(b)?.lift);
ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(b1.x, b1.y); ctx.stroke();
}
ctx.setLineDash([]);
for (const { e, no } of rows) drawElec(ctx, p, e, S, r, { label: String(no), color: '#9a3412', lift: stacks.get(e.id)?.lift, stacked: stacks.get(e.id)?.ids.length > 1 });
for (const { e } of rows) taken.push({ ...symbolCenter(p, e, S, r, stacks.get(e.id)?.lift), hw: r * 1.8, hh: r * 1.8 });
drawOpeningLabels(ctx, p, derived, S, sc, { size: 24, taken });
const lx = W - 1000 + 40; let ly = 270;
ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK;
ctx.font = '700 44px system-ui, sans-serif'; ctx.fillText('Legende', lx, ly); ly += 70;
const sum = elecSummary(p); const total = sum.reduce((s, x) => s + x.count, 0);
for (const cat of ELEC_CATS) {
const items = sum.filter((x) => ELEC_KINDS[x.kind].cat === cat);
if (!items.length) continue;
ctx.font = '600 32px system-ui, sans-serif'; ctx.fillStyle = MUTE; ctx.fillText(cat, lx, ly); ly += 56;
for (const it of items) {
ctx.save(); ctx.translate(lx + 50, ly + (isCeiling({ kind: it.kind }) ? 16 : 34)); ctx.lineWidth = 3; ctx.strokeStyle = '#9a3412'; ctx.fillStyle = '#fff7ea'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
drawSymbol(ctx, it.kind, 20); ctx.restore();
ctx.fillStyle = INK; ctx.font = '34px system-ui, sans-serif'; ctx.fillText(it.name, lx + 130, ly);
ctx.textAlign = 'right'; ctx.fillText(`${it.count}×`, W - 90, ly); ctx.textAlign = 'left';
ctx.font = '26px system-ui, sans-serif'; ctx.fillStyle = MUTE;
ctx.fillText(isCeiling({ kind: it.kind }) ? 'an der Decke' : `Höhe meist ${modeHeight(p, it.kind)} cm`, lx + 130, ly + 36);
ly += 92;
}
ly += 14;
}
const bands = stripSum(p);
if (bands.count) {
drawStrip(ctx, { w: 8, kelvin: 4000, pts: [{ x: 0, y: 24 }, { x: 0, y: 0 }, { x: 62, y: 0 }] }, (P) => ({ x: lx + 20 + P.x, y: ly + 6 + P.y }), 1, { line: '#9a3412', width: 3 });
ctx.fillStyle = INK; ctx.font = '34px system-ui, sans-serif'; ctx.fillText(STRIP_NAME, lx + 130, ly); ctx.textAlign = 'right'; ctx.fillText(fmtM(bands.m), W - 90, ly); ctx.textAlign = 'left';
ctx.font = '26px system-ui, sans-serif'; ctx.fillStyle = MUTE; const names = [...new Set(Object.values(p.strips).flatMap((s) => stripRooms(p, derived, s)))].map((id) => p.rooms[id].name).join(', ');
for (const t of [`Leistung zusammen ca. ${Math.round(bands.watt)} W${names ? `, ${names}` : ''}`, 'Zuleitung und Netzteil an einem Ende vorsehen']) for (const l of wrap(ctx, t, 0, 0, W - 90 - lx - 130)) { ctx.fillText(l, lx + 130, ly + 36); ly += 34; }
ly += 72;
}
if (!total) { ctx.fillStyle = MUTE; ctx.font = '32px system-ui, sans-serif'; ctx.fillText('Noch keine Auslässe gesetzt.', lx, ly); ly += 60; }
else { ctx.fillStyle = INK; ctx.font = '700 36px system-ui, sans-serif'; ctx.fillText(`Gesamt: ${total} Auslässe`, lx, ly); ly += 80; }
const aw = p.meta.aw || 2;
ctx.fillStyle = INK; ctx.font = '700 34px system-ui, sans-serif'; ctx.fillText(`Ausstattung nach DIN 18015-2 (Wert ${aw})`, lx, ly); ly += 48;
ctx.font = '26px system-ui, sans-serif';
for (const r of equipmentCheck(p, derived)) {
const bad = r.rows.filter((x) => !x.ok);
ctx.fillStyle = bad.length ? '#b42318' : '#15803d';
const txt = `${bad.length ? '✗' : '✓'} ${r.name} (${ROOM_TYPES[r.type]}): ${bad.length ? bad.map((x) => `${x.label} ${x.have}/${x.need}`).join(', ') : 'Mindestausstattung erreicht'}`;
wrap(ctx, txt, lx, ly, W - 90 - lx).forEach((l) => { ctx.fillText(l, lx, ly); ly += 34; });
}
const warns = elecWarnings(p, derived);
for (const w of warns) { ctx.fillStyle = '#b42318'; wrap(ctx, `! ${w.text}`, lx, ly, W - 90 - lx).forEach((l) => { ctx.fillText(l, lx, ly); ly += 32; }); }
ly += 20;
ctx.fillStyle = MUTE; ctx.font = '26px system-ui, sans-serif';
for (const t of ['Nummern an den Symbolen entsprechen der Auslassliste.', 'Gestapelte Symbole sitzen an derselben Stelle der Wand übereinander, Höhen siehe Auslassliste.', 'Kreise an den Wänden: Wandnummer je Raum, im Uhrzeigersinn gezählt.', 'Gestrichelte Linien verbinden Schalter und Leuchten derselben Gruppe.', 'Symbole angelehnt an DIN EN 60617, Höhen und Zonen nach DIN 18015-3, Richtwerte Ausstattung nach DIN 18015-2 / RAL-RG 678. Ersetzt keine Prüfung durch eine Elektrofachkraft.']) {
wrap(ctx, t, lx, ly, W - 90 - lx).forEach((l) => { ctx.fillText(l, lx, ly); ly += 34; }); ly += 10;
}
return c;
}
function wrap(ctx, text, x, y, maxW) {
const out = []; let cur = '';
for (const w of text.split(' ')) { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
if (cur) out.push(cur);
return out;
}
function modeHeight(p, kind) {
const m = new Map();
for (const e of Object.values(p.elec)) if (e.kind === kind) m.set(e.y, (m.get(e.y) || 0) + 1);
return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ELEC_KINDS[kind].y;
}

const COLS = [['Nr', 90], ['Raum', 520], ['Wand', 200], ['Art', 900], ['Höhe', 200], ['von links', 330], ['Gruppe', 280], ['Bemerkung', 1400]];
function listPages(p, derived, rows, title, startPage, totalPages) {
const { w: W, h: H } = SHEET;
const perPage = 40; const out = [];
for (let pg = 0; pg * perPage < Math.max(rows.length, 1); pg++) {
const c = document.createElement('canvas'); c.width = W; c.height = H;
const ctx = c.getContext('2d');
frame(ctx, W, H, title, 'Auslassliste', startPage + pg, totalPages);
let y = 290; ctx.textBaseline = 'middle';
let x = 100;
ctx.font = '700 32px system-ui, sans-serif'; ctx.fillStyle = INK;
for (const [h, w] of COLS) { ctx.fillText(h, x, y); x += w; }
ctx.beginPath(); ctx.moveTo(90, y + 34); ctx.lineTo(W - 90, y + 34); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
y += 76;
ctx.font = '30px system-ui, sans-serif';
for (const { e, loc, no } of rows.slice(pg * perPage, (pg + 1) * perPage)) {
const cells = [no, loc.room, loc.wallLabel, ELEC_KINDS[e.kind].name, isCeiling(e) ? 'Decke' : `${e.y} cm`, isCeiling(e) ? `${loc.fromLeft} / ${loc.fromTop}` : `${loc.fromLeft} cm`, e.group || '', e.note || ''];
if ((no % 2) === 0) { ctx.fillStyle = '#f5f6f8'; ctx.fillRect(90, y - 32, W - 180, 64); }
ctx.fillStyle = INK; x = 100;
cells.forEach((v, i) => { ctx.fillText(clip(ctx, String(v), COLS[i][1] - 24), x, y); x += COLS[i][1]; });
y += 64;
}
if (!rows.length) { ctx.fillStyle = MUTE; ctx.fillText('Noch keine Auslässe gesetzt.', 100, y); }
ctx.fillStyle = MUTE; ctx.font = '26px system-ui, sans-serif';
ctx.fillText('„von links“: Abstand der Auslassmitte von der linken Raumecke, mit Blick auf die Wand (Deckenauslässe: von links / von oben im Raum).', 100, H - 90);
out.push(c);
}
return out;
}
function clip(ctx, s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(`${s}…`).width > w) s = s.slice(0, -1); return `${s}…`; }

export function renderElecSheets(p, derived) {
const rows = elecList(p, derived);
const title = p.name || 'Projekt';
const nList = Math.max(1, Math.ceil(rows.length / 40));
const total = 1 + nList;
return [planPage(p, derived, rows, title, total), ...listPages(p, derived, rows, title, 2, total)];
}
