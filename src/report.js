import { planFarbe } from './palette.js';
import { OPENING_NAMES, openingType } from './model.js';
import { dist } from './geom2d.js';
import { roomAt } from './rooms.js';
import { dividerLine } from './dividers.js';
import { clearance, clearText } from './roofplan.js';
import { computeQuantities, buildLines } from './quantities.js';
import { opening } from './elecplan.js';
import { sizeText, sillText } from './openings.js';
import { nischenSeite, nischenTiefe } from './nische.js';
import { hatTrichter, trichterText } from './leibung.js';
import { drawLeuchte, isOver } from './leuchten.js';
import { isKamin, kamine, drawKamin } from './kamin.js';
import { isStuetze, drawStuetzen, mengenName } from './stuetze.js';
import { stripSum, drawStrip, fmtM } from './lichtband.js';
import { drawOpeningLabels } from './opening-labels.js';
import { skyGroups, skyGroupText, skyPose, skyCorners, skySize, skyRoom } from './skylights.js';

const f2 = (n) => (Math.round(n * 100) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f0 = (n) => Math.round(n).toLocaleString('de-DE');

export function buildReport(p, derived, lib) {
const q = computeQuantities(p, derived);
const name = (id) => lib.def(p, id)?.name || id;
const items = new Map();   // Raum-ID -> Name -> Anzahl
for (const it of Object.values(p.items)) {
const rid = roomAt(derived, it);
if (!rid) continue;
if (!items.has(rid)) items.set(rid, new Map());
const m = items.get(rid); const name = mengenName(it); m.set(name, (m.get(name) || 0) + 1);
}
const rooms = Object.values(derived.rooms).map((d) => {
const r = d.room; const qr = q.rooms.find((x) => x.id === r.id);
const walls = d.loop.map((h, i) => {
const len = dist(...d.faces[i]);
const w = p.walls[h.wid]; const side = w.sides?.[h.fwd ? 'L' : 'R'] || {};
const ops = Object.values(p.openings).filter((o) => o.wallId === w.id && (o.kind !== 'niche' || nischenSeite(o) === (h.fwd ? 'L' : 'R'))).map((o) => (o.kind === 'window' ? `Fenster ${sizeText(o)} cm, ${sillText(o)}${hatTrichter(o) ? `, ${trichterText(o, derived.leibungen?.[o.id])}` : ''}` : o.kind === 'niche' ? `Wandnische ${sizeText(o)} cm, ${f0(nischenTiefe(w, o))} cm tief, ${sillText(o)}` : OPENING_NAMES[openingType(o)] || o.kind));
return { no: i + 1, length: len / 100, material: w.hidden ? 'offen (Raumteiler)' : name(side.mat), tile: w.hidden ? '' : side.tileTo > 0 ? `${name(side.tile)} bis ${f0(side.tileTo)} cm` : '', openings: ops };
});
const xs = d.inner.map((a) => a.x); const ys = d.inner.map((a) => a.y);
const opens = { door: 0, window: 0, open: 0 };
for (const o of Object.values(p.openings)) {
const sides = derived.wallSides[o.wallId] || {};
if (sides.L === r.id || sides.R === r.id) opens[o.kind] = (opens[o.kind] || 0) + 1;
}
const facts = [
['Fläche', `${f2(d.area)} m²`], ['Umfang', `${f2(qr.perimeter)} m`], ['Raumhöhe', d.follows ? `${clearText(clearance(d))}${clearance(d).high - clearance(d).low < 1 ? '' : d.room.open ? ' (offen bis zum Dach)' : ' (unter dem Dach)'}` : `${f0(r.height)} cm${r.slope?.on ? ' (mit Dachschräge)' : ''}`],
['Boden', name(r.floor.mat)], ['Decke', name(r.ceilingMat)],
['Wandfläche', `${f2(qr.wallArea)} m²`], ['davon gefliest', `${f2(qr.tileArea)} m²`],
['Türen / Fenster / Durchgänge', `${opens.door} / ${opens.window} / ${opens.open}`],
];
const sky = skyGroups(p, derived, r.id); if (sky.length) facts.push(['Dach- und Deckenfenster', skyGroupText(sky)]);
const band = stripSum(p, derived, r.id); if (band.count) facts.push(['Lichtband in der Decke', `${fmtM(band.m)}, ca. ${f0(band.watt)} W`]);
if (Number(r.floor.z)) facts.push(['Bodenhöhe', `${r.floor.z > 0 ? '+' : ''}${f0(r.floor.z)} cm`]);
return {
id: r.id, name: r.name, area: d.area, facts, walls,
items: [...(items.get(r.id) || [])].map(([n, c]) => ({ name: n, count: c })),
box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
};
});
const res = buildLines(p, derived, lib);
return {
title: p.name || 'Raumplan', date: new Date().toLocaleDateString('de-DE'),
totalArea: rooms.reduce((s, r) => s + r.area, 0), rooms,
lines: res.lines.map((l) => ({ group: l.group, label: l.label, qty: l.qty, unit: l.unit, note: l.note, ...(l.key === 'opening:sky' ? { parts: res.q.skyGroups } : {}) })),
};
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function reportHtml(rep, images = {}) {
const img = (src, alt) => (src ? `<img src="${esc(src)}" alt="${esc(alt)}">` : '');
const ri = (id) => images.rooms?.[id] || {};
const nav = rep.rooms.map((r) => `<a href="#raum-${esc(r.id)}">${esc(r.name)}</a>`).join('');
const rows = rep.rooms.map((r) => `<tr><td><a href="#raum-${esc(r.id)}">${esc(r.name)}</a></td><td class="n">${f2(r.area)} m²</td></tr>`).join('');
const sections = rep.rooms.map((r) => `
<section id="raum-${esc(r.id)}">
<h2>${esc(r.name)}</h2>
<div class="grid">
<figure>${img(ri(r.id).plan, `Grundriss ${r.name}`)}<figcaption>Grundriss</figcaption></figure>
<figure>${img(ri(r.id).view3d, `3D-Ansicht ${r.name}`)}<figcaption>3D-Ansicht</figcaption></figure>
</div>
<div class="grid">
<table><tbody>${r.facts.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
<div>
<h3>Möbel und Ausstattung</h3>
${r.items.length ? `<ul>${r.items.map((i) => `<li>${i.count > 1 ? `${i.count}× ` : ''}${esc(i.name)}</li>`).join('')}</ul>` : '<p class="mute">Keine Möbel im Raum.</p>'}
</div>
</div>
<h3>Wände</h3>
<table class="list"><thead><tr><th>Nr.</th><th class="n">Länge</th><th>Oberfläche</th><th>Fliesen</th><th>Öffnungen</th></tr></thead>
<tbody>${r.walls.map((w) => `<tr><td>${w.no}</td><td class="n">${f2(w.length)} m</td><td>${esc(w.material)}</td><td>${esc(w.tile)}</td><td>${esc(w.openings.join(', '))}</td></tr>`).join('')}</tbody></table>
</section>`).join('');
const groups = [...new Set(rep.lines.map((l) => l.group))];
const lines = groups.map((g) => `<tr class="grp"><th colspan="3">${esc(g)}</th></tr>${rep.lines.filter((l) => l.group === g).map((l) => `<tr><td>${esc(l.label)}${l.note ? `<div class="mute">${esc(l.note)}</div>` : ''}</td><td class="n">${f2(l.qty)}</td><td>${esc(l.unit)}</td></tr>`).join('')}`).join('');
return `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(rep.title)} – Raummappe</title>
<style>
:root{color-scheme:light;--ink:#1f2328;--mute:#5b626b;--line:#d8dde3;--acc:#2b5fd9}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:#f4f6f8}
header{background:#fff;border-bottom:1px solid var(--line);padding:20px max(16px,calc(50% - 480px))}
h1{margin:0;font-size:28px}h2{margin:0 0 12px;font-size:22px}h3{margin:18px 0 6px;font-size:16px}
main{max-width:960px;margin:0 auto;padding:16px}
section{background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px;margin:0 0 16px}
nav{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}nav a{padding:4px 12px;border:1px solid var(--line);border-radius:99px;text-decoration:none;color:var(--acc);background:#fff;font-size:14px}
a{color:var(--acc)}.mute{color:var(--mute);font-size:14px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:0 0 8px}
figure{margin:0}img{width:100%;height:auto;border:1px solid var(--line);border-radius:8px;display:block}figcaption{color:var(--mute);font-size:13px;margin-top:4px}
table{width:100%;border-collapse:collapse;font-size:15px}th,td{text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);vertical-align:top}
.n{text-align:right;white-space:nowrap}.list thead th{color:var(--mute);font-weight:600;font-size:13px}.grp th{background:#eef1f5;font-size:13px;color:var(--mute)}
ul{margin:0;padding-left:20px}
footer{text-align:center;color:var(--mute);font-size:13px;padding:8px 0 32px}
@media(max-width:640px){.grid{grid-template-columns:1fr}}
@media print{body{background:#fff}header{border:0}section{break-inside:avoid;border:0;padding:0 0 12px}nav{display:none}}
</style></head><body>
<header><h1>${esc(rep.title)}</h1><div class="mute">Raummappe vom ${esc(rep.date)} · ${rep.rooms.length} ${rep.rooms.length === 1 ? 'Raum' : 'Räume'} · ${f2(rep.totalArea)} m² Wohnfläche</div><nav>${nav}</nav></header>
<main>
<section><h2>Übersicht</h2>
<div class="grid"><figure>${img(images.overview, 'Gesamtplan')}<figcaption>Grundriss</figcaption></figure>
<figure>${img(images.overview3d, 'Gesamtansicht 3D')}<figcaption>3D-Ansicht</figcaption></figure></div>
<table><thead class="list"><tr><th>Raum</th><th class="n">Fläche</th></tr></thead><tbody>${rows}<tr><th>Gesamt</th><th class="n">${f2(rep.totalArea)} m²</th></tr></tbody></table>
</section>
${sections}
<section><h2>Materialliste</h2><table><tbody>${lines || '<tr><td class="mute">Noch keine Positionen.</td></tr>'}</tbody></table></section>
</main>
<footer>Erstellt mit dem Raumplaner. Diese Datei funktioniert ohne Internet und lässt sich über „Drucken“ als PDF speichern.</footer>
</body></html>`;
}

const INK = '#1f2328'; const MUTE = '#5b626b';
export const PAGE = { w: 4200, h: 2970 };   // A3 quer

export function drawPlan(p, derived, box, W, H, opts = {}) {
const c = document.createElement('canvas'); c.width = W; c.height = H;
const ctx = c.getContext('2d');
ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
const pad = opts.pad ?? 100;
const bw = box.x1 - box.x0 + 2 * pad; const bh = box.y1 - box.y0 + 2 * pad;
const sc = Math.min(W / bw, H / bh);
const ox = (W - bw * sc) / 2 - (box.x0 - pad) * sc; const oy = (H - bh * sc) / 2 - (box.y0 - pad) * sc;
const S = (P) => ({ x: ox + P.x * sc, y: oy + P.y * sc });
const fs = Math.max(14, Math.min(W, H) / 40);
const fills = ['#eef3f9', '#f9f3e8', '#edf5ec', '#f8eef2', '#efeef8', '#f6f4e6'];
let i = 0;
for (const d of Object.values(derived.rooms)) {
ctx.beginPath(); d.inner.forEach((q, k) => { const a = S(q); k ? ctx.lineTo(a.x, a.y) : ctx.moveTo(a.x, a.y); }); ctx.closePath();
const on = !opts.room || opts.room === d.room.id;
ctx.fillStyle = on ? fills[i % fills.length] : '#f6f6f6'; ctx.fill(); i++;
}
ctx.lineCap = 'square'; ctx.strokeStyle = '#2e3440';
for (const w of Object.values(p.walls)) {
const A = S(p.nodes[w.a]); const B = S(p.nodes[w.b]);
if (w.hidden) { dividerLine(ctx, A, B); continue; }
ctx.lineWidth = Math.max(3, w.thick * sc);
ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
}
ctx.lineCap = 'butt';
for (const o of Object.values(p.openings)) opening(ctx, p, o, S, sc, derived);
for (const it of kamine(p)) { const a = S(it); ctx.save(); ctx.translate(a.x, a.y); ctx.rotate((it.rot * Math.PI) / 180); drawKamin(ctx, it, sc); ctx.restore(); }   // gehört zum Bau, auch ohne Möbel
const taken = [];   // Beschriftungen, denen die Fenstermaße ausweichen
if (opts.furniture) {
ctx.font = `${Math.round(fs * 0.7)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
for (const it of Object.values(p.items).sort((a, b) => isOver(a) - isOver(b))) {
const a = S(it);
ctx.save(); ctx.translate(a.x, a.y); ctx.rotate((it.rot * Math.PI) / 180);
if (isKamin(it) || isStuetze(it) || drawLeuchte(ctx, it, sc)) { ctx.restore(); continue; }
const w = it.w * sc; const h = it.d * sc;
ctx.fillStyle = `${planFarbe(p, it)}cc`; ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
ctx.restore();
if (w > fs * 2.5 && h > fs) { ctx.fillStyle = INK; ctx.fillText(it.name.length > 22 ? `${it.name.slice(0, 21)}…` : it.name, a.x, a.y); taken.push({ x: a.x, y: a.y, hw: Math.min(22, it.name.length) * fs * 0.2, hh: fs * 0.45 }); }
}
}
drawStuetzen(ctx, p, S, sc);   // auch ohne Möbel und über ihnen (Säule im Schrank)
for (const s of Object.values(p.strips || {})) drawStrip(ctx, s, S, sc, { width: 3, min: 12 });
for (const sk of Object.values(p.skylights || {})) {   // Dach- und Deckenfenster gestrichelt: liegen über der Schnittebene
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) continue;
const q = skyCorners(sk, skyPose(d, sk)).map(S);
ctx.beginPath(); q.forEach((a, k) => (k ? ctx.lineTo(a.x, a.y) : ctx.moveTo(a.x, a.y))); ctx.closePath();
ctx.fillStyle = 'rgba(150,205,240,.35)'; ctx.fill(); ctx.strokeStyle = '#2b7bb0'; ctx.lineWidth = 3; ctx.setLineDash([14, 9]); ctx.stroke(); ctx.setLineDash([]);
if (opts.furniture && opts.text !== false) { const a = S(sk); ctx.font = `600 ${Math.round(fs * 0.6)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1d5f8a'; ctx.fillText(skySize(sk), a.x, a.y); }
}
ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
for (const d of opts.text === false ? [] : Object.values(derived.rooms)) {
if (opts.room && opts.room !== d.room.id) continue;
let cx = 0; let cy = 0; for (const q of d.inner) { cx += q.x / d.inner.length; cy += q.y / d.inner.length; }
const a = S({ x: cx, y: cy });
taken.push({ x: a.x, y: a.y - (opts.furniture ? fs : 0), hw: Math.max(6, d.room.name.length + (opts.furniture ? 9 : 0)) * fs * 0.3, hh: fs * (opts.furniture ? 0.6 : 1.3) });
if (opts.furniture) { ctx.font = `600 ${Math.round(fs * 0.8)}px system-ui, sans-serif`; ctx.fillStyle = MUTE; ctx.fillText(`${d.room.name}, ${f2(d.area)} m²`, a.x, a.y - fs); continue; }
ctx.font = `700 ${fs}px system-ui, sans-serif`; ctx.fillStyle = INK; ctx.fillText(d.room.name, a.x, a.y - fs * 0.6);
ctx.font = `${Math.round(fs * 0.8)}px system-ui, sans-serif`; ctx.fillStyle = MUTE; ctx.fillText(`${f2(d.area)} m²`, a.x, a.y + fs * 0.6);
}
const inRoom = (o) => { const s = derived.wallSides[o.wallId] || {}; return !opts.room || s.L === opts.room || s.R === opts.room; };
if (opts.text !== false) drawOpeningLabels(ctx, p, derived, S, sc, { size: Math.round(fs * 0.6), taken, only: inRoom });
return c;
}

const wrapLines = (ctx, text, maxW) => {
const out = []; let cur = '';
for (const w of String(text).split(' ')) { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
if (cur) out.push(cur);
return out;
};
function frame(rep, title, page, pages) {
const { w: W, h: H } = PAGE;
const c = document.createElement('canvas'); c.width = W; c.height = H;
const ctx = c.getContext('2d');
ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(40, 40, W - 80, H - 80);
ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = INK;
ctx.font = '700 64px system-ui, sans-serif'; ctx.fillText(title, 90, 135);
ctx.font = '36px system-ui, sans-serif'; ctx.fillStyle = MUTE; ctx.fillText(rep.title, 90, 190);
ctx.textAlign = 'right'; ctx.fillText(`Seite ${page} von ${pages}`, W - 90, 135); ctx.fillText(rep.date, W - 90, 190);
ctx.beginPath(); ctx.moveTo(40, 215); ctx.lineTo(W - 40, 215); ctx.strokeStyle = INK; ctx.stroke();
ctx.textAlign = 'left';
return { c, ctx };
}
const drawImage = (ctx, src, x, y, w, h) => {   // src: Canvas oder Bild, einpassen und mittig
if (!src) return;
const k = Math.min(w / src.width, h / src.height);
ctx.drawImage(src, x + (w - src.width * k) / 2, y + (h - src.height * k) / 2, src.width * k, src.height * k);
};
function table(ctx, rows, x, y, w, rowH, font) {
ctx.font = font; ctx.textBaseline = 'middle';
for (const [k, v] of rows) {
ctx.fillStyle = MUTE; ctx.textAlign = 'left'; ctx.fillText(k, x, y + rowH / 2);
ctx.fillStyle = INK; ctx.textAlign = 'right'; ctx.fillText(v, x + w, y + rowH / 2);
ctx.strokeStyle = '#d8dde3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + rowH); ctx.lineTo(x + w, y + rowH); ctx.stroke();
y += rowH;
}
ctx.textAlign = 'left';
return y;
}

export function renderReportPages(rep, pics) {
const { w: W, h: H } = PAGE;
const pages = [];
const total = 1 + rep.rooms.length + 1;
{
const { c, ctx } = frame(rep, 'Übersicht', 1, total);
drawImage(ctx, pics.overview, 90, 250, 2500, H - 250 - 110);
const x = 2700; let y = 270; const w = W - 90 - x;
if (pics.overview3d) { drawImage(ctx, pics.overview3d, x, y, w, 900); y += 940; }
ctx.fillStyle = INK; ctx.font = '700 44px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText('Räume', x, y + 24); y += 70;
y = table(ctx, [...rep.rooms.map((r) => [r.name, `${f2(r.area)} m²`]), ['Gesamt', `${f2(rep.totalArea)} m²`]], x, y, w, 56, '34px system-ui, sans-serif');
pages.push(c);
}
rep.rooms.forEach((r, n) => {
const { c, ctx } = frame(rep, r.name, n + 2, total);
const pic = pics.rooms?.[r.id] || {};
drawImage(ctx, pic.plan, 90, 250, 1900, H - 250 - 110);
const x = 2080; const w = W - 90 - x; let y = 260;
if (pic.view3d) { drawImage(ctx, pic.view3d, x, y, w, 1000); y += 1040; }
y = table(ctx, r.facts, x, y, w, 56, '34px system-ui, sans-serif') + 40;
ctx.textBaseline = 'middle';
if (r.items.length && y < H - 200) {
ctx.fillStyle = INK; ctx.font = '700 36px system-ui, sans-serif'; ctx.fillText('Möbel und Ausstattung', x, y + 20); y += 56;
ctx.font = '30px system-ui, sans-serif'; ctx.fillStyle = INK;
const txt = r.items.map((i) => `${i.count > 1 ? `${i.count}× ` : ''}${i.name}`).join(', ');
for (const l of wrapLines(ctx, txt, w).slice(0, Math.max(1, Math.floor((H - 120 - y) / 40)))) { ctx.fillText(l, x, y + 18); y += 40; }
}
pages.push(c);
});
{
const { c, ctx } = frame(rep, 'Materialliste', total, total);
let x = 90; let y = 260; const colW = (W - 180 - 80) / 2;
ctx.textBaseline = 'middle';
for (const g of [...new Set(rep.lines.map((l) => l.group))]) {
const ls = rep.lines.filter((l) => l.group === g).flatMap((l) => [l, ...(l.parts || []).map((q) => ({ label: `   davon ${q.label}`, qty: q.count, unit: l.unit }))]);
if (y + 56 * (ls.length + 1) > H - 100 && x === 90) { x = 90 + colW + 80; y = 260; }
ctx.fillStyle = INK; ctx.font = '700 38px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(g, x, y + 28); y += 64;
y = table(ctx, ls.map((l) => [l.label.length > 34 ? `${l.label.slice(0, 33)}…` : l.label, `${f2(l.qty)} ${l.unit}`]), x, y, colW, 52, '32px system-ui, sans-serif') + 24;
}
if (!rep.lines.length) { ctx.fillStyle = MUTE; ctx.font = '36px system-ui, sans-serif'; ctx.fillText('Noch keine Positionen.', x, y + 28); }
pages.push(c);
}
return pages;
}
