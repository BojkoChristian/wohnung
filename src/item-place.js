import { addItem } from './model.js';
import { placeItem } from './collision.js';
import { bankAn } from './leibung.js';
import { leuchteOf, fitNew } from './leuchten.js';
import { STUETZE, isStuetze, bisOben, hinweis, wiePfetten } from './stuetze.js';

export const NO_ROOM = 'Hier ist kein Platz.';

export function planItem(p, preset, raw, { alt = false, rot = 0, derived = null } = {}) {
const g = p.meta.grid || 10; const frei = alt || !!bankAn(p, raw); const on = (v) => (frei ? v : Math.round(v / g) * g);
const q = { seq: 0, items: {} }; const it = q.items[addItem(q, preset, on(raw.x), on(raw.y))];
it.id = null; it.rot = rot;
const at = placeItem(p, it, { dock: !alt });
if (derived && leuchteOf(it)) { const x0 = it.w; if (at) Object.assign(it, at); fitNew(p, derived, it, raw); return { ok: !!at || it.w !== x0, it }; }   // Leuchte: gleich in richtiger Höhe
Object.assign(it, at);
if (derived && isStuetze(it)) { const o = bisOben(p, derived, it); if (o) Object.assign(it, { h: o.h, lage: { schnitt: o.schnitt } }); return { ok: !!at, it, hinweis: at ? hinweis(p, derived, it) : '' }; }   // Stütze: gleich so hoch, wie sie wird
return { ok: !!at, it };
}

export const placing = (ed) => ed.tool === 'item' || ed.tool === 'stuetze';
export const vorlage = (ed) => (ed.tool === 'stuetze' ? STUETZE : ed.hooks.preset?.() || 'box');
export const preview = (ed, raw, alt = false) => ({ ...planItem(ed.p, vorlage(ed), raw, { alt, rot: ed.itemRot || 0, derived: ed.d }), raw });
export function turn(ed) {
ed.itemRot = ((ed.itemRot || 0) + 90) % 360; ed.dirty = true;
if (ed.itemGhost) ed.itemGhost = preview(ed, ed.itemGhost.raw);
ed.hooks.onTurn?.();
}

export function place(ed, raw, alt = false) {
const g = preview(ed, raw, alt);
if (!g.ok) { ed.hooks.toast?.(NO_ROOM); return null; }
let id;
ed.store.apply((p) => { id = addItem(p, vorlage(ed), g.it.x, g.it.y); const it = p.items[id]; if (isStuetze(it)) wiePfetten(p, it); for (const k of ['rot', 'w', 'h', 'y0']) it[k] = g.it[k]; if (g.it.bank) it.bank = g.it.bank; if (g.it.hang !== undefined) it.hang = g.it.hang; });
ed.setTool('select'); ed.select({ type: 'item', id });
return id;
}

export function drawHinweis(ed, it, text) {
const { ctx } = ed; const c = ed.toScreen(it); ctx.save(); ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
const W = ed.c.width / (ed.dpr || 1); const w = ctx.measureText(text).width + 18; const x = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, c.x)); const oben = c.y - (Math.max(it.w, it.d) * ed.view.s) / 2 - 34; const y = oben > 14 ? oben : c.y + (Math.max(it.w, it.d) * ed.view.s) / 2 + 34;
ctx.fillStyle = text.startsWith('unter') ? '#15803d' : '#2f6fed'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 11, w, 22, 11); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(text, x, y + 0.5); ctx.restore();
}

export function drawGhost(ed) {
const z = ed.drag?.kind === 'item' && ed.drag.moved && ed.p.items[ed.drag.id]; if (isStuetze(z)) drawHinweis(ed, z, hinweis(ed.p, ed.d, z));   // beim Ziehen einer Stütze
const g = ed.itemGhost; if (!g) return;
const { ctx } = ed; const c = ed.toScreen(g.it); const least = leuchteOf(g.it) ? 14 : 0; const w = Math.max(least, g.it.w * ed.view.s); const h = Math.max(least, g.it.d * ed.view.s); const color = g.ok ? '#2f6fed' : '#d92d20';
ctx.save(); ctx.translate(c.x, c.y); ctx.rotate((g.it.rot * Math.PI) / 180);
ctx.fillStyle = color; ctx.globalAlpha = g.ok ? 0.12 : 0.3; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.globalAlpha = 1;
ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.restore();
if (g.ok) { if (g.hinweis) drawHinweis(ed, g.it, g.hinweis); return; }
ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
const tw = ctx.measureText(NO_ROOM).width + 16;
ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(c.x - tw / 2, c.y - 34, tw, 20, 10); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(NO_ROOM, c.x, c.y - 23.5);
}
