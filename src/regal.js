import { roomAt, ceilingAt } from './rooms.js';
import { itemBase } from './levels.js';

export const BRETT = 2.8;            // Dicke der Bretter
const FACH_B = 46; const FACH_H = 35;  // angestrebte Fachgröße
const SOCKEL = 5; const FREI = 15;     // unter diesem Maß lohnt kein Fach mehr
const rad = (d) => (d * Math.PI) / 180;

export function regalTop(p, derived, it) {
if (!it.regal?.slope || !derived) return () => it.h;
const base = itemBase(p, derived, it) + (it.y0 || 0); const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0));
const tiefen = [-it.d / 2 - 8, -it.d / 2, 0, it.d / 2, it.d / 2 + 8];   // auch knapp daneben: Das Regal steht oft auf der Grenze zweier Räume
return (lx) => {
let h = it.h; const x0 = Math.max(-it.w / 2 + 0.5, Math.min(it.w / 2 - 0.5, lx));
for (const lz of tiefen) { const P = { x: it.x + x0 * c - lz * s, y: it.y + x0 * s + lz * c }; const r = roomAt(derived, P); if (r) h = Math.min(h, ceilingAt(derived, r, P.x, P.y) - base - 1); }
return Math.max(20, h);
};
}

export function regalParts(it, top = () => it.h) {
const { w, d } = it; const z0 = -d / 2; const z1 = d / 2; const n = Math.max(1, Math.round(w / FACH_B)); const bretter = []; const faecher = [];
const X = Array.from({ length: n + 1 }, (_, i) => -w / 2 + BRETT / 2 + ((w - BRETT) * i) / n);   // Mitte der senkrechten Bretter
const T = X.map((x) => top(x)); const boden = SOCKEL + BRETT; const minTop = Math.min(...T);
const flach = (a, b, y) => bretter.push({ x0: a, x1: b, y0: [y, y], y1: [y + BRETT, y + BRETT], z0: z0 + 0.4, z1: z1 - 0.4, senkrecht: false });
const hoehe = (x) => { const k = Math.max(0, Math.min(n - 1, X.findIndex((q, i) => i < n && x <= X[i + 1]))); const t = (x - X[k]) / (X[k + 1] - X[k]); return T[k] + (T[k + 1] - T[k]) * t; };   // Deckbretter sind je Fach gerade
bretter.push({ x0: -w / 2 + 3, x1: w / 2 - 3, y0: [0, 0], y1: [SOCKEL, SOCKEL], z0: z0 + 4, z1: z1 - 4, sockel: true });
for (const x of X) { const a = x - BRETT / 2; const b = x + BRETT / 2; bretter.push({ x0: a, x1: b, y0: [0, 0], y1: [Math.max(boden, hoehe(a) - BRETT), Math.max(boden, hoehe(b) - BRETT)], z0, z1, senkrecht: true }); }
const hoch = Math.max(...T) - boden - BRETT; const reihen = Math.max(1, Math.round(hoch / FACH_H)); const schritt = minTop === Math.max(...T) ? (hoch + BRETT) / reihen : FACH_H + BRETT;   // gerade Oberkante: Fächer gleich hoch
for (let i = 0; i < n; i++) {
const a = X[i] + BRETT / 2; const b = X[i + 1] - BRETT / 2; const decke = Math.min(hoehe(a), hoehe(b)) - BRETT;
flach(a, b, SOCKEL);
bretter.push({ x0: i ? X[i] : -w / 2, x1: i === n - 1 ? w / 2 : X[i + 1], y0: [hoehe(i ? X[i] : -w / 2) - BRETT, hoehe(i === n - 1 ? w / 2 : X[i + 1]) - BRETT], y1: [hoehe(i ? X[i] : -w / 2), hoehe(i === n - 1 ? w / 2 : X[i + 1])], z0, z1, senkrecht: false });
for (let k = 0, y = boden; ; k++) {
const next = y + schritt - BRETT; const letzte = next + BRETT + FREI > decke;
faecher.push({ x0: a, x1: b, y, h: (letzte ? decke : next) - y, spalte: i, reihe: k });
if (letzte) break; flach(a, b, next); y = next + BRETT;
}
}
return { bretter, faecher };
}

const MUSTER = ['buecher', 'leer', 'vase', 'stapel', 'buecher', 'korb', 'leer', 'pflanze', 'buecher', 'schale', 'leer', 'vase', 'stapel'];
export const dekoIn = (f) => { const m = MUSTER[(f.spalte * 5 + f.reihe * 3) % MUSTER.length]; return f.h < 24 && ['buecher', 'pflanze', 'vase'].includes(m) ? 'stapel' : m; };
