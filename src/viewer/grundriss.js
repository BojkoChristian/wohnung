import { drawPlan } from '../report.js';
import { kastenEcken } from '../leibung-plan.js';

const zahl = (v) => v.toLocaleString('de-AT', { maximumFractionDigits: 1 });

export function grundriss(p, derived, flaeche) {
const pts = [...Object.values(p.nodes), ...kastenEcken(derived)]; const xs = pts.map((n) => n.x); const ys = pts.map((n) => n.y);
const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
const pad = 30; const bw = box.x1 - box.x0 + 2 * pad; const bh = box.y1 - box.y0 + 2 * pad;
const dreh = (flaeche.hoehe > flaeche.breite) === (bw > bh);
const css = Math.min(flaeche.breite / (dreh ? bh : bw), flaeche.hoehe / (dreh ? bw : bh));   // CSS-Pixel je cm
const sc = Math.min(css * 6, 3000 / Math.max(bw, bh)); const k = sc / css;                  // Zeichenpixel je cm bzw. je CSS-Pixel
const items = Object.fromEntries(Object.entries(p.items).map(([id, it]) => [id, { ...it, name: '' }]));
const flach = drawPlan({ ...p, items }, derived, box, Math.round(bw * sc), Math.round(bh * sc), { furniture: true, pad, text: false });
const c = document.createElement('canvas'); c.width = dreh ? flach.height : flach.width; c.height = dreh ? flach.width : flach.height;
const ctx = c.getContext('2d');
ctx.save(); if (dreh) { ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); } ctx.drawImage(flach, 0, 0); ctx.restore();
c.style.width = `${c.width / k}px`; c.style.height = `${c.height / k}px`;
const punkt = (q) => { const x = (q.x - box.x0 + pad) * sc; const y = (q.y - box.y0 + pad) * sc; return dreh ? { x: c.width - y, y: x } : { x, y }; };
beschriften(ctx, p, derived, punkt, k);
return c;
}

function beschriften(ctx, p, derived, punkt, k) {
const belegt = []; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
const schrift = (z) => { ctx.font = `${z.fett ? 650 : 400} ${z.px * k}px system-ui, sans-serif`; };
const masse = (zeilen) => ({ w: Math.max(...zeilen.map((z) => { schrift(z); return ctx.measureText(z.t).width; })), h: zeilen.reduce((s, z) => s + z.px * 1.25 * k, 0) });
for (const [id, d] of Object.entries(derived.rooms).sort((a, b) => b[1].area - a[1].area)) {
const name = p.rooms[id]?.name; if (!name) continue;
const ecken = d.inner.map(punkt); const ex = ecken.map((q) => q.x); const ey = ecken.map((q) => q.y);
const raum = { w: Math.max(...ex) - Math.min(...ex), h: Math.max(...ey) - Math.min(...ey) };
const mitte = punkt({ x: d.inner.reduce((s, q) => s + q.x / d.inner.length, 0), y: d.inner.reduce((s, q) => s + q.y / d.inner.length, 0) });
const qm = { t: `${zahl(d.area)} m²`, px: 11 }; const n = (px, t = name) => ({ t, px, fett: true });
const worte = name.split(' ');
const fassungen = [[n(13), qm], ...(worte.length > 1 ? [[n(12, worte[0]), n(12, worte.slice(1).join(' ')), qm], [n(12, worte[0]), n(12, worte.slice(1).join(' '))]] : []), [n(13)], [n(11)], [n(9)]];
const stellen = [0, -1, 1, -2, 2].map((v) => ({ x: mitte.x, y: mitte.y + v * 16 * k }));
const passt = (m, s, hoch) => {
const w = hoch ? m.h : m.w; const h = hoch ? m.w : m.h;
if (w > raum.w + 2 * k || h > raum.h + 2 * k) return null;
const r = { x0: s.x - w / 2, y0: s.y - h / 2, x1: s.x + w / 2, y1: s.y + h / 2 };
return belegt.some((b) => r.x0 < b.x1 && r.x1 > b.x0 && r.y0 < b.y1 && r.y1 > b.y0) ? null : r;
};
let wahl = null;
for (const zeilen of fassungen) {
const m = masse(zeilen);
for (const hoch of [false, true]) for (const s of stellen) { const r = !wahl && passt(m, s, hoch); if (r) wahl = { zeilen, s, hoch, r, m }; }
if (wahl) break;
}
if (!wahl) continue;
belegt.push(wahl.r);
ctx.save(); ctx.translate(wahl.s.x, wahl.s.y); if (wahl.hoch) ctx.rotate(-Math.PI / 2);
let y = -wahl.m.h / 2;
for (const z of wahl.zeilen) {
const h = z.px * 1.25 * k; schrift(z);
ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3 * k; ctx.strokeText(z.t, 0, y + h / 2);
ctx.fillStyle = z.fett ? '#1f2328' : '#5b626b'; ctx.fillText(z.t, 0, y + h / 2); y += h;
}
ctx.restore();
}
}

export function zoombar(blatt) {
const finger = new Map(); let s = 1; let x = 0; let y = 0;
const setzen = () => {
const c = blatt.firstChild; if (!c) return;
const grenze = (v, gross, raum) => { const frei = Math.max(0, (gross * s - raum) / 2); return Math.max(-frei, Math.min(frei, v)); };
x = grenze(x, c.clientWidth, blatt.clientWidth); y = grenze(y, c.clientHeight, blatt.clientHeight);
c.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
};
const zoom = (faktor, px, py) => {   // um den Punkt (px, py), gemessen ab der Mitte des Blatts
const neu = Math.max(1, Math.min(6, s * faktor));
x = px - ((px - x) * neu) / s; y = py - ((py - y) * neu) / s; s = neu;
};
const ab = (e) => { const r = blatt.getBoundingClientRect(); return { x: e.clientX - r.x - r.width / 2, y: e.clientY - r.y - r.height / 2 }; };
blatt.addEventListener('pointerdown', (e) => { finger.set(e.pointerId, ab(e)); blatt.setPointerCapture(e.pointerId); });
blatt.addEventListener('pointermove', (e) => {
const alt = finger.get(e.pointerId); if (!alt) return;
const neu = ab(e); const andere = [...finger].find(([id]) => id !== e.pointerId)?.[1];
if (andere) {
const d0 = Math.hypot(alt.x - andere.x, alt.y - andere.y); const d1 = Math.hypot(neu.x - andere.x, neu.y - andere.y);
x += (neu.x - alt.x) / 2; y += (neu.y - alt.y) / 2;
if (d0 > 5) zoom(d1 / d0, (neu.x + andere.x) / 2, (neu.y + andere.y) / 2);
} else { x += neu.x - alt.x; y += neu.y - alt.y; }
finger.set(e.pointerId, neu); setzen();
});
for (const art of ['pointerup', 'pointercancel']) blatt.addEventListener(art, (e) => finger.delete(e.pointerId));
blatt.addEventListener('wheel', (e) => { e.preventDefault(); const q = ab(e); zoom(Math.exp(-e.deltaY / 300), q.x, q.y); setzen(); }, { passive: false });
return () => { s = 1; x = 0; y = 0; finger.clear(); setzen(); };
}
