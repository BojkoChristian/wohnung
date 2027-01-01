import * as THREE from 'three';
import { mosaikZelle } from './mosaik.js';
import { fliesenwechsel } from './fliesenwechsel.js';


function mulberry32(seed) {
let a = seed >>> 0;
return () => {
a = (a + 0x6d2b79f5) >>> 0;
let t = a;
t = Math.imul(t ^ (t >>> 15), t | 1);
t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
}

export function sampleCanvas(kind, wCm, hCm) {
const longSide = 512;
const asp = wCm / hCm;
const w = asp >= 1 ? longSide : Math.max(64, Math.round(longSide * asp));
const h = asp >= 1 ? Math.max(64, Math.round(longSide / asp)) : longSide;
const c = document.createElement('canvas');
c.width = w;
c.height = h;
const ctx = c.getContext('2d');
const rnd = mulberry32(kind.length * 977 + w);
const palette = {
white: { base: '#f1f1ee', dark: '#d9d9d4', light: '#ffffff' },
concrete: { base: '#9d9d99', dark: '#7f7f7b', light: '#b8b8b3' },
anthracite: { base: '#3d4045', dark: '#2a2c30', light: '#52565c' },
}[kind] || { base: '#cccccc', dark: '#aaaaaa', light: '#eeeeee' };
ctx.fillStyle = palette.base;
ctx.fillRect(0, 0, w, h);
if (kind === 'white') {
const g = ctx.createLinearGradient(0, 0, w, h);
g.addColorStop(0, 'rgba(255,255,255,0.7)');
g.addColorStop(0.5, 'rgba(255,255,255,0)');
g.addColorStop(1, 'rgba(0,0,0,0.06)');
ctx.fillStyle = g;
ctx.fillRect(0, 0, w, h);
} else {
for (let i = 0; i < 90; i++) {
const r = 18 + rnd() * 70;
const x = rnd() * w;
const y = rnd() * h;
const g = ctx.createRadialGradient(x, y, 0, x, y, r);
const col = rnd() > 0.5 ? palette.light : palette.dark;
g.addColorStop(0, `${col}30`);
g.addColorStop(1, `${col}00`);
ctx.fillStyle = g;
ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
for (let i = 0; i < 2600; i++) {
ctx.fillStyle = rnd() > 0.5 ? `${palette.light}22` : `${palette.dark}22`;
ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
}
}
return c;
}

function drawCover(ctx, src, x, y, w, h, rotate) {
const cover = (dx, dy, dw, dh) => {
const s = Math.max(dw / src.width, dh / src.height);
const rw = src.width * s;
const rh = src.height * s;
ctx.drawImage(src, dx + (dw - rw) / 2, dy + (dh - rh) / 2, rw, rh);
};
if (rotate) {
ctx.save();
ctx.translate(x + w / 2, y + h / 2);
ctx.rotate(Math.PI / 2);
cover(-h / 2, -w / 2, h, w);
ctx.restore();
} else {
cover(x, y, w, h);
}
}

export const LAYOUTS = {
straight: { label: 'Gerade (Kreuzfuge)', offsets: [0] },
half: { label: 'Halbverband (Versatz 1/2)', offsets: [0, 1 / 2] },
third: { label: 'Drittelverband (Versatz 1/3)', offsets: [0, 1 / 3, 2 / 3] },
quarter: { label: 'Viertelverband (Versatz 1/4)', offsets: [0, 1 / 4, 1 / 2, 3 / 4] },
wild: { label: 'Wilder Verband (zufällig versetzt)', offsets: [0, 0.37, 0.81, 0.19, 0.58, 0.92] },
diag: { label: 'Diagonal (45°)', offsets: [0], angle: 45 },
herring: { label: 'Fischgrät (Fliesen 45° geneigt)', herring: true, angle: 0 },
herring90: { label: 'Fischgrät (Fliesen gerade, 90°)', herring: true, angle: 45 },
};

function drawRows(def, source, offsets) {
const tw = def.w / 100;
const th = def.h / 100;
const grout = def.grout / 1000;
const wechsel = fliesenwechsel(def, offsets);
const rows = wechsel.reihen;
const cellW = wechsel.spalten * (tw + grout);
const cellH = rows * (th + grout);
const ppm = Math.min(1200, 2048 / Math.max(tw + grout, offsets.length * (th + grout)), 4096 / Math.max(cellW, cellH));
const W = Math.max(8, Math.round(cellW * ppm));
const H = Math.max(8, Math.round(cellH * ppm));

const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
ctx.fillStyle = def.groutColor || '#c4c4bf';
ctx.fillRect(0, 0, W, H);

const visible = Math.max(grout, 0.0035);
const inset = ((visible - grout) / 2) * ppm;
const pw = tw * ppm;
const ph = th * ppm;
const g = grout * ppm;
for (let r = 0; r < rows; r++) {
const y = r * (ph + g) + g / 2;
const off = offsets[r % offsets.length] * (pw + g);
for (let k = -1; k <= wechsel.spalten; k++) {
const x = g / 2 + off + k * (pw + g);
ctx.save();
ctx.beginPath();
ctx.rect(x + inset, y + inset, pw - 2 * inset, ph - 2 * inset);
ctx.clip();
const [sx, sy] = wechsel.lage(r, k);
if (sx < 0 || sy < 0) { ctx.translate(x + pw / 2, y + ph / 2); ctx.scale(sx, sy); ctx.translate(-x - pw / 2, -y - ph / 2); }
drawCover(ctx, source, x, y, pw, ph, !!def.rotateImage);
ctx.restore();
}
}
return { canvas, cellW, cellH };
}

function drawHerringbone(def, source) {
const tl = Math.max(def.w, def.h) / 100;   // lange Seite
const ts = Math.min(def.w, def.h) / 100;   // kurze Seite
const grout = def.grout / 1000;
const Lp = tl + grout;
const Wp = ts + grout;
const cellW = Math.SQRT2 * Wp;
const cellH = Math.SQRT2 * Lp;
const ppm = Math.min(1200, 2048 / Math.max(cellW, cellH));
const W = Math.max(8, Math.round(cellW * ppm));
const H = Math.max(8, Math.round(cellH * ppm));

const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
ctx.fillStyle = def.groutColor || '#c4c4bf';
ctx.fillRect(0, 0, W, H);

const visible = Math.max(grout, 0.0035);
const visL = Lp - visible;
const visS = Wp - visible;
const portrait = def.w < def.h;
const imgRot = portrait !== !!def.rotateImage;
const k0 = Math.SQRT1_2 * ppm;
const T = [k0, k0, k0, -k0, 0, 0];
const toPx = (u, v) => [k0 * (u + v), k0 * (u - v)];

const place = (cu, cv, quarter) => {
const halfU = quarter ? Wp / 2 : Lp / 2;
const halfV = quarter ? Lp / 2 : Wp / 2;
const xs = [];
const ys = [];
for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
const [x, y] = toPx(cu + du * halfU, cv + dv * halfV);
xs.push(x);
ys.push(y);
}
if (Math.max(...xs) < 0 || Math.min(...xs) > W || Math.max(...ys) < 0 || Math.min(...ys) > H) return;
ctx.save();
ctx.setTransform(...T);
ctx.translate(cu, cv);
ctx.scale(1, -1);                         // Bild: y nach unten = v nach unten
ctx.rotate(quarter ? Math.PI / 2 : 0);
ctx.beginPath();
ctx.rect(-visL / 2, -visS / 2, visL, visS);
ctx.clip();
drawCover(ctx, source, -(tl) / 2, -(ts) / 2, tl, ts, imgRot);
ctx.restore();
};

const kk = Math.ceil(Lp / Wp) + 3;
for (let k = -kk; k <= kk; k++) {
for (let j = -2; j <= 2; j++) {
const ox = k * Wp - j * Lp;
const oy = k * Wp + j * Lp;
place(ox + Lp / 2, oy + Wp / 2, false);                 // waagrechte Fliese
place(ox + Lp + Wp / 2, oy + Wp - Lp / 2, true);        // senkrechte Fliese
}
}
return { canvas, cellW, cellH };
}

export function buildTileTexture(def, source, maxAnisotropy = 4) {
const lay = LAYOUTS[def.layout] || LAYOUTS.straight;
const { canvas, cellW, cellH } = def.mosaik ? mosaikZelle(def, lay.offsets) : lay.herring ? drawHerringbone(def, source) : drawRows(def, source, lay.offsets);
const texture = new THREE.CanvasTexture(canvas);
texture.wrapS = THREE.RepeatWrapping;
texture.wrapT = THREE.RepeatWrapping;
texture.colorSpace = THREE.SRGBColorSpace;
texture.anisotropy = maxAnisotropy;
texture.repeat.set(1 / cellW, 1 / cellH);
texture.center.set(0, 0);
texture.rotation = (((lay.angle || 0) + (def.turn === 1 ? 90 : 0)) * Math.PI) / 180;   // turn: um 90° gedreht
texture.needsUpdate = true;
return { texture, cellW, cellH };
}

export async function readPhoto(file, maxSide = 1024) {
const bmp = await createImageBitmap(file);
const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
const canvas = document.createElement('canvas');
canvas.width = Math.max(1, Math.round(bmp.width * s));
canvas.height = Math.max(1, Math.round(bmp.height * s));
canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
bmp.close?.();
const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
return { canvas, blob };
}

export async function blobToCanvas(blob) {
const bmp = await createImageBitmap(blob);
const canvas = document.createElement('canvas');
canvas.width = bmp.width;
canvas.height = bmp.height;
canvas.getContext('2d').drawImage(bmp, 0, 0);
bmp.close?.();
return canvas;
}

const DB_NAME = 'planer';
const STORE = 'kv';

function openDb() {
return new Promise((resolve, reject) => {
try {
const req = indexedDB.open(DB_NAME, 1);
req.onupgradeneeded = () => req.result.createObjectStore(STORE);
req.onsuccess = () => resolve(req.result);
req.onerror = () => reject(req.error);
} catch (err) {
reject(err);
}
});
}

const withTimeout = (promise, ms) => Promise.race([promise, new Promise((res) => setTimeout(() => res(null), ms))]);

export function kvGet(key) {
return withTimeout((async () => {
try {
const db = await openDb();
return await new Promise((resolve, reject) => {
const q = db.transaction(STORE).objectStore(STORE).get(key);
q.onsuccess = () => resolve(q.result ?? null);
q.onerror = () => reject(q.error);
});
} catch {
return null;
}
})(), 2000);
}

export function kvSet(key, value) {
return withTimeout((async () => {
try {
const db = await openDb();
return await new Promise((resolve) => {
const tx = db.transaction(STORE, 'readwrite');
tx.objectStore(STORE).put(value, key);
tx.oncomplete = () => resolve(true);
tx.onerror = () => resolve(false);
tx.onabort = () => resolve(false);
});
} catch {
return false;
}
})(), 2000);
}

const STRICT_MS = 10000;
const orFail = (promise) => new Promise((resolve, reject) => {
const t = setTimeout(() => reject(new Error('Der lokale Speicher antwortet nicht')), STRICT_MS);
promise.then(resolve, () => reject(new Error('Der lokale Speicher ist voll oder gesperrt'))).finally(() => clearTimeout(t));
});
const inTx = (mode, fn) => orFail(openDb().then((db) => new Promise((resolve, reject) => {
const tx = db.transaction(STORE, mode);
const req = fn(tx.objectStore(STORE));
tx.oncomplete = () => resolve(req?.result);
tx.onerror = () => reject(tx.error);
tx.onabort = () => reject(tx.error);
})));
export const kvRead = async (key) => (await inTx('readonly', (s) => s.get(key))) ?? null;
export const kvWrite = (key, value) => inTx('readwrite', (s) => s.put(value, key));
export const kvRemove = (key) => inTx('readwrite', (s) => s.delete(key));
export const kvKeys = (prefix) => inTx('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(prefix, `${prefix}\uffff`)));
export const kvUpdate = (key, change) => inTx('readwrite', (s) => {
const q = s.get(key);
q.onsuccess = () => s.put(change(q.result ?? null), key);
});

export function kvDel(key) {
return withTimeout((async () => {
try {
const db = await openDb();
return await new Promise((resolve) => {
const tx = db.transaction(STORE, 'readwrite');
tx.objectStore(STORE).delete(key);
tx.oncomplete = () => resolve(true);
tx.onerror = () => resolve(false);
tx.onabort = () => resolve(false);
});
} catch {
return false;
}
})(), 2000);
}
