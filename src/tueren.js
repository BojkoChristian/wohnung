export const TUER_OBERFLAECHEN = { weiss: 'Weiß', eiche: 'Eiche hell', nussbaum: 'Nussbaum', nussbaum_hell: 'Nussbaum hell', schwarzeiche: 'Eiche schwarz', salbei: 'Salbei' };
export const ZARGE = { breite: 5, vor: 1.6, futter: 2 };
const FUGE = 0.4;     // zwischen Blatt und Zarge
const BLATT = 4;      // Dicke des Türblatts, mindestens
const GRIFF = 105;    // Höhe des Drückers über dem Boden

export const isLeafDoor = (o) => o?.kind === 'door' && !o.slide;
export const finishOf = (o) => (isLeafDoor(o) && Object.hasOwn(TUER_OBERFLAECHEN, o.finish) ? o.finish : null);
export const trimOf = (o) => (finishOf(o) ? ZARGE.breite : 0);
export function setFinish(o, v) { if (Object.hasOwn(TUER_OBERFLAECHEN, v)) o.finish = v; else delete o.finish; return o; }
export function setAllDoors(p, v) {
const list = Object.values(p.openings).filter(isLeafDoor);
for (const o of list) setFinish(o, v);
return list.length;
}

export function doorParts(o, wd, h, th, space = {}) {
const out = [];
const box = (part, u0, u1, y0, y1, n0, n1) => { if (u1 - u0 > 0.01 && y1 - y0 > 0.01 && Math.abs(n1 - n0) > 0.01) out.push({ part, u0, u1, y0, y1, n0: Math.min(n0, n1), n1: Math.max(n0, n1) }); };
const f = Math.min(ZARGE.futter, wd / 8);
const sw = o.swing >= 0 ? 1 : -1;   // Aufschlagseite: dort liegt das Blatt bündig
const above = Math.max(0, Math.min(ZARGE.breite, space.above ?? ZARGE.breite));
box('zarge', 0, f, 0, h, -th, th); box('zarge', wd - f, wd, 0, h, -th, th); box('zarge', f, wd - f, h - f, h, -th, th);
for (const [key, s] of [['L', 1], ['R', -1]]) {
const b = (v) => Math.max(0, Math.min(ZARGE.breite, v ?? ZARGE.breite));
const lo = b(space[key]?.lo); const hi = b(space[key]?.hi); const n0 = s * th; const n1 = s * (th + ZARGE.vor);
box('zarge', -lo, f, 0, h - f, n0, n1); box('zarge', wd - f, wd + hi, 0, h - f, n0, n1);
box('zarge', -lo, wd + hi, h - f, h + above, n0, n1);
}
const front = sw * (th + 1.2); const back = sw * Math.max(-th, Math.min(-Math.max(1, th - 6), th + 1.2 - BLATT)); const stop = sw * Math.max(-th, sw * back - 1.5);
const a = f + FUGE; const z = wd - f - FUGE; const top = h - f - FUGE;
box('blatt', a, z, 0.7, top, back, front);
const lip = f + 1.4;
box('zarge', f, lip, 0, h - f, stop, back); box('zarge', wd - lip, wd - f, 0, h - f, stop, back); box('zarge', lip, wd - lip, h - lip, h - f, stop, back);
const deep = front - sw * 1;
box('fuge', f, a, 0, h - f, back, deep); box('fuge', z, wd - f, 0, h - f, back, deep); box('fuge', a, z, top, h - f, back, deep);
const line = back - sw * 0.1;   // dieselbe Fuge von der Bandgegenseite
box('fuge', lip, lip + 0.3, 0.7, h - lip, line, back); box('fuge', wd - lip - 0.3, wd - lip, 0.7, h - lip, line, back); box('fuge', lip, wd - lip, h - lip - 0.3, h - lip, line, back);
const atEnd = !!o.hinge; const dir = atEnd ? 1 : -1; const u = atEnd ? a + 6 : z - 6; const y = Math.min(GRIFF, h / 2 + 5);
for (const [face, s] of [[front, sw], [back, -sw]]) {
const q = (part, du, dy, su, sy, from, to) => box(part, u + du - su / 2, u + du + su / 2, y + dy - sy / 2, y + dy + sy / 2, face + s * from, face + s * to);
q('metall', 0, 0, 5, 5, 0, 0.8); q('metall', 0, 0, 1.8, 1.8, 0.8, 4.2); q('metall', dir * 5.6, 0, 13, 1.8, 3.4, 4.8);
q('metall', 0, -9, 4.4, 4.4, 0, 0.7); q('fuge', 0, -9, 0.5, 1.6, 0.7, 0.8);
}
const hu = atEnd ? wd - f - FUGE / 2 : f + FUGE / 2;
for (const y0 of [22, h - 38]) box('metall', hu - 0.8, hu + 0.8, y0, y0 + 11, front - sw * 0.4, front + sw * 0.9);
return out;
}
