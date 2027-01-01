import { roomAt } from './rooms.js';

export const istHinten = (it) => !!it.hinten && it.aufschlag === 'hinten';
export const tueren = (it) => (istHinten(it) ? it.hinten.leaves : it.leaves) || [];
export const geschlossenesModell = (it) => (istHinten(it) && it.hinten.model) || it.model;
export const offenesModell = (it) => (istHinten(it) ? it.hinten.openModel : it.openModel);
export function setAufschlag(it, side) { if (side === 'hinten' && it.hinten) it.aufschlag = 'hinten'; else delete it.aufschlag; }

export function bogenVon(l, w, h) {
const x = l.at * w; const R = Math.abs(l.len) * w; const winkel = l.winkel || 90;
const a0 = l.len > 0 ? 0 : Math.PI; const dreh = (l.len > 0 ? 1 : -1) * l.side; const a1 = a0 + (dreh * winkel * Math.PI) / 180;
return { x, y: (l.side * h) / 2, R, winkel, a0, a1, gegen: dreh < 0 };
}

const RICHTUNG = [['Süden', 0, 1], ['Westen', -1, 0], ['Norden', 0, -1], ['Osten', 1, 0]];
export function aufschlagZiel(p, derived, it, side = istHinten(it) ? 'hinten' : 'vorn') {
const leaves = (side === 'hinten' ? it.hinten?.leaves : it.leaves) || []; const a = ((it.rot || 0) * Math.PI) / 180; const c = Math.cos(a); const s = Math.sin(a); const sum = new Map();
for (const l of leaves) {
const lx = (l.at + l.len / 2) * it.w; const ly = l.side * (it.d / 2 + 30);
const r = derived && roomAt(derived, { x: it.x + lx * c - ly * s, y: it.y + lx * s + ly * c }); const name = r && p.rooms[r]?.name;
if (name) sum.set(name, (sum.get(name) || 0) + Math.abs(l.len));
}
const v = leaves[0]?.side ?? (side === 'hinten' ? -1 : 1); const dx = -s * v; const dy = c * v;
const himmel = RICHTUNG.reduce((m, q) => (q[1] * dx + q[2] * dy > m[1] * dx + m[2] * dy ? q : m))[0];
return { raeume: [...sum.keys()].sort((x, y) => sum.get(y) - sum.get(x)), himmel };
}
