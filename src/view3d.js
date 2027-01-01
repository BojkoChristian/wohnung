import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { wallTopAt, wallTopFace, topBreaks, roomAt, ceilingAt, floorZ, wallZ } from './rooms.js';
import { groundAt, itemBase, walkMove, isWalk } from './levels.js';
import { buildStair } from './stairs3d.js';
import { elecPlace, isCeiling } from './elec.js';
import { ceilingSteps, stepSpan, wallPattern, partsOf, straightOn } from './dividers.js';
import { cabinetParts, cabinetTop, furnierUV, furnierBahn, frontDef, drawWood, TEXTURE_CM } from './cabinet.js';
import { Picker3D } from './pick3d.js';
import { skyHole, skyHoleAbove, buildSkylights, roofBase, roofHoles, wallsToGlass } from './skylight3d.js';
import { skyRoom, skyWalls, skyPose, skyCorners } from './skylights.js';
import { wallReach } from './skyarea.js';
import { buildHouseRoof } from './roof3d.js';
import { buildStrips, BandGlow } from './lichtband3d.js';
import { buildLeuchte, freeLeuchte } from './leuchten3d.js';
import { leuchteOf, ceilingOver } from './leuchten.js';
import { sunPosition, sunDir, skyLux, skyColor, normRoof, normSite, roofFrame, roofFaces, roofToPlan, facePlane, luxMap, luxColor } from './daylight.js';
import { pointInPoly, polyOverlap } from './geom2d.js';
import { kelvinOf, kelvinToHex, bodyColor } from './lighting.js';
import { LampLight, ContactShade } from './lamps3d.js';
import { Werkstoffe, werkUV, UV as WERK_UV } from './werkstoffe.js';
import { loese, planFarbe, frontFlaeche, frontFuge, griffFlaeche, tuerFlaeche, sockelFlaeche, fensterFlaeche, altTuerFlaeche, pfettenFlaeche, leuchtFlaeche, leuchtHolz, farbeVon } from './palette.js';
import { werkstoff } from './werkstoff-data.js';
import { regalTop } from './regal.js';
import { buildRegal, freeRegal } from './regal3d.js';
import { buildSockel } from './sockel3d.js';
import { isKamin, kaminAnsicht, kaminWand } from './kamin.js';
import { wandRollen, wandDahinter } from './eingeputzt.js';
import { finishOf, ZARGE } from './tueren.js';
import { buildDoor, doorMaterial, lackMaterial } from './tueren3d.js';
import { buildGlasbruestung } from './bruestung3d.js';
import { buildPurlins, freePurlins } from './pfetten3d.js';
import { Spiegelbilder } from './spiegel3d.js';
import { wallLen, openingType } from './model.js';
import { gapOf, gapHole } from './spalt.js';
import { buildGaps, GapGlow } from './spalt3d.js';
import { windowParts } from './openings.js';
import { isNiche } from './nische.js';
import { stirnSeiten } from './surfaces.js';
import { nische3d } from './nische3d.js';
import { leibung3d } from './leibung3d.js';
import { flaeche } from './palette.js';
import { einbauLoecher } from './einbau.js';
import { clamp } from './geom2d.js';
import { collideCircle } from './collision.js';
import { geschlossenesModell, offenesModell } from './aufschlag.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { GLTFExporter } from '../vendor/GLTFExporter.js';
import { baueMoebel, verlaufsBild } from './engine/bau3d.js';

const M = 0.01;
const SEAM = 0.05;           // cm: So weit überlappen Wandstücke in einer Flucht, sonst blitzt an der Naht Punkt für Punkt durch, was dahinter liegt
const KANTE = 5;             // cm: Wände bis hierher sind nur Stufenkanten (im Plan hell, siehe editor2d.js)
const UEBER = 0.2;           // cm: so weit steht der Bodenbelag auf einer Stufenkante über die Wandflächen
const SHADE = 12;            // cm: Abstand des Schattenwerfers über der Decke
export const surfaceKey = (mat, layout, turn) => (layout || Number(turn) ? `${mat}@${layout || ''}@${Number(turn) ? 1 : 0}` : mat);

class Batch {
constructor() { this.groups = new Map(); }
g(key) { if (!this.groups.has(key)) this.groups.set(key, { pos: [], nor: [], uv: [] }); return this.groups.get(key); }
poly(key, pts, normal) {
if (pts.length < 3) return;
const g = this.g(key);
const [a, b, c] = pts;
const e1 = [b.x - a.x, b.y - a.y, b.z - a.z];
const e2 = [c.x - a.x, c.y - a.y, c.z - a.z];
const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
let nn = normal || n;
if (!normal || n[0] * normal[0] + n[1] * normal[1] + n[2] * normal[2] < 0) { /* Windung umdrehen */ }
const flip = nn && (n[0] * nn[0] + n[1] * nn[1] + n[2] * nn[2] < 0);
const len = Math.hypot(...nn) || 1;
nn = nn.map((v) => v / len);
for (let i = 1; i < pts.length - 1; i++) {
const tri = flip ? [pts[0], pts[i + 1], pts[i]] : [pts[0], pts[i], pts[i + 1]];
for (const v of tri) {
g.pos.push(v.x, v.y, v.z); g.nor.push(...nn);
if (v.u != null) g.uv.push(v.u, v.v ?? 0);
else if (Math.abs(nn[1]) > 0.7) g.uv.push(v.x, v.z);                                  // waagerechte Fläche: Draufsicht
else g.uv.push(v.x * Math.abs(nn[2]) + v.z * Math.abs(nn[0]), v.y);                    // senkrechte Fläche: entlang der Kante
}
}
}
box(key, c, ax, ay, az, sx, sy, sz) {
const P = (i, j, k) => ({ x: c.x + ax.x * sx * i / 2 + ay.x * sy * j / 2 + az.x * sz * k / 2, y: c.y + ax.y * sx * i / 2 + ay.y * sy * j / 2 + az.y * sz * k / 2, z: c.z + ax.z * sx * i / 2 + ay.z * sy * j / 2 + az.z * sz * k / 2 });
const f = (pts, n) => this.poly(key, pts, n);
f([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], [az.x, az.y, az.z]);
f([P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1)], [-az.x, -az.y, -az.z]);
f([P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1)], [ax.x, ax.y, ax.z]);
f([P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)], [-ax.x, -ax.y, -ax.z]);
f([P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)], [ay.x, ay.y, ay.z]);
f([P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], [-ay.x, -ay.y, -ay.z]);
}
}

function clipY(pts, y, keepBelow) {
const out = [];
const inside = (q) => (keepBelow ? q.y <= y + 1e-9 : q.y >= y - 1e-9);
for (let i = 0; i < pts.length; i++) {
const a = pts[i];
const b = pts[(i + 1) % pts.length];
const ia = inside(a);
const ib = inside(b);
if (ia) out.push(a);
if (ia !== ib) { const s = (y - a.y) / (b.y - a.y); out.push({ t: a.t + (b.t - a.t) * s, y }); }
}
return out;
}

function openEnd(p, w, nid, degree) {
const N = p.nodes[nid]; const at = degree[nid].map((id) => { const q = p.walls[id]; const F = p.nodes[q.a === nid ? q.b : q.a]; const l = Math.hypot(F.x - N.x, F.y - N.y) || 1; return { q, x: (F.x - N.x) / l, y: (F.y - N.y) / l }; });
if (at.length < 2 || at.some(({ q }) => q.hidden || (q.height || 0) !== (w.height || 0) || (q.z0 || 0) !== (w.z0 || 0))) return true;
const through = at.some((a) => at.some((b) => a.x * b.x + a.y * b.y < -0.99 && (![a.q, b.q].includes(w) || a.q.thick === b.q.thick)));
const [a, b] = at; const dot = a.x * b.x + a.y * b.y;
return !through && (at.length > 2 || dot < -0.99 || dot > 0.9);   // Gehrung: nur bei sehr spitzem Winkel offen
}

function clipPoly(poly, f) {
const out = [];
for (let i = 0; i < poly.length; i++) {
const a = poly[i]; const b = poly[(i + 1) % poly.length]; const fa = f(a); const fb = f(b);
if (fa >= 0) out.push(a);
if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
}
return out.length >= 3 ? out : [];
}
export function subtractRect(poly, r) {
const pieces = [];
let rem = poly;
const sides = [(P) => (P.x - r.cx) * r.t.x + (P.y - r.cy) * r.t.y - r.hw, (P) => -((P.x - r.cx) * r.t.x + (P.y - r.cy) * r.t.y) - r.hw, (P) => (P.x - r.cx) * r.n.x + (P.y - r.cy) * r.n.y - r.hd, (P) => -((P.x - r.cx) * r.n.x + (P.y - r.cy) * r.n.y) - r.hd];
for (const out of sides) {
const o = clipPoly(rem, out); if (o.length) pieces.push(o);
rem = clipPoly(rem, (P) => -out(P));
if (!rem.length) break;
}
return pieces;
}

function quadRect(h) {
const v = (a, b) => ({ x: b.u - a.u, y: b.v - a.v }); const e = v(h[0], h[1]); const f = v(h[0], h[3]); const le = Math.hypot(e.x, e.y) || 1; const lf = Math.hypot(f.x, f.y) || 1;
return { cx: (h[0].u + h[2].u) / 2, cy: (h[0].v + h[2].v) / 2, t: { x: e.x / le, y: e.y / le }, n: { x: f.x / lf, y: f.y / lf }, hw: le / 2, hd: lf / 2 };
}

const LIGHT = {
tag: { h: 3.0, s: 1.05, f: 0.7, fc: '#d2e4ff', bg: '#e4e8ee', sc: '#ffffff', shade: 0.28, refl: 1, direct: 0.26, bounce: 0.04, soft: 0.35, warm: 1.7, halo: 1, grow: 1.8, shadows: false },
abend: { h: 0.5, s: 0.24, f: 0.06, bg: '#a9a7b3', sc: '#ffb878', shade: 0.35, refl: 0.2, direct: 0.8, bounce: 0.65, soft: 0.1, warm: 1.35, halo: 0.9, shadows: true, eye: { from: 4, power: 0.12 }, cap: [1, 2] },
nacht: { h: 0.15, s: 0.08, f: 0.01, bg: '#1d2230', sc: '#8ea2ff', shade: 0.35, refl: 0.07, direct: 0.8, bounce: 0.55, soft: 0.1, warm: 1.35, halo: 0.9, shadows: true, eye: { from: 4, power: 0.12 }, cap: [1, 2] },
sonne: { f: 0, shade: 0.3, direct: 0.7, bounce: 0.5, soft: 0.2, halo: 0.85, shadows: true },
};

function setBack(mat) { if (!mat.polygonOffset) { mat.polygonOffset = true; mat.polygonOffsetFactor = 1; mat.polygonOffsetUnits = 4; } }

export class View3D {
constructor(container, lib) {
this.lib = lib;
this.container = container;
this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
container.appendChild(this.renderer.domElement);
this.scene = new THREE.Scene();
this.scene.background = new THREE.Color('#e4e8ee');
this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
this.renderer.toneMappingExposure = 1.05;
this.renderer.shadowMap.enabled = true;
this.renderer.shadowMap.type = THREE.PCFShadowMap;
this.renderer.shadowMap.autoUpdate = false;   // Schatten ändern sich nur mit dem Plan, nicht mit der Kamera (siehe update)
this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
this.camera.position.set(8, 9, 12);
this.controls = new OrbitControls(this.camera, this.renderer.domElement);
this.controls.enableDamping = false;
this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
this.controls.addEventListener('change', () => this.dirty());
this.hemi = new THREE.HemisphereLight('#f4f8ff', '#b8aea0', 1.25);
this.scene.add(this.hemi);
this.sun = new THREE.DirectionalLight('#ffffff', 1.6);
this.sun.position.set(6, 12, 8);
this.sun.castShadow = true;
this.sun.shadow.mapSize.set(2048, 2048);
this.sun.shadow.bias = -0.0004;
this.sun.shadow.normalBias = 0.03;
Object.assign(this.sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 });
this.scene.add(this.sun);
this.fill = new THREE.DirectionalLight('#e8efff', 0);   // von unten: hellt nur Decken und Schrägen auf, wie Licht, das der Boden zurückwirft
this.fill.position.set(0, -1, 0); this.scene.add(this.fill);
this.lamps = new LampLight();         // Licht der Leuchten
this.werk = new Werkstoffe(this.renderer, () => this.dirty());   // Oberflächen der realistischen Möbel
this.spiegel = new Spiegelbilder(() => [this.picker.selGroup, this.picker.dotGroup, this.picker.ghostGroup]);
this.shade = new ContactShade();      // weicher Schatten unter Möbeln
this.bands = new BandGlow();          // Schein der Lichtbänder auf der Decke
this.gaps = new GapGlow();             // Schatten und Schein im Spalt zwischen Decke und Wand
this.scene.add(this.lamps.group, this.shade.group, this.bands.group, this.gaps.group);
this.lighting = 'tag';
this.walk = null;                     // Rundgang: { yaw, pitch, keys, saved }
this.hover = false;                   // Maus über der 3D-Ansicht
this.flyKeys = new Set();             // WASD-Navigation in der normalen 3D-Ansicht
this.keyActive = () => this.hover;    // von der App überschreibbar (z. B. reine 3D-Ansicht)
this.initFly();
this.picker = new Picker3D(this);      // Anklicken und Ziehen von Wänden, Öffnungen, Möbeln … in 3D
this.lastP = null;
this.group = new THREE.Group();
this.scene.add(this.group);
this.modelGroup = new THREE.Group();   // importierte 3D-Modelle (Geometrie wird geteilt, nicht entsorgen)
this.scene.add(this.modelGroup);
this.models = new Map();               // Modell-ID -> { obj, size }
this.onModelsChanged = null;
this.opts = { ceiling: false };
this.needs = true;
this.fitted = false;
new ResizeObserver(() => this.resize()).observe(container);
this.resize();
let last = performance.now();
const loop = (now = performance.now()) => {
requestAnimationFrame(loop);
const dt = Math.min(0.1, (now - last) / 1000); last = now;
if (this.walk) this.walkStep(dt); else this.flyStep(dt);
if (this.needs) { this.needs = false; this.renderer.render(this.scene, this.camera); }
};
loop();
}
setLighting(mode) {
this.lighting = mode;
this.applyLightMode();
this.dirty();
if (this.lastP) this.update(this.lastP, this.lastD);   // Dach, Deckenschatten und Helligkeitskarte hängen vom Modus ab
}
sunState(p = this.lastP) {
const site = normSite(p?.site);
const pos = sunPosition(site.lat, site.month, site.hour);
return { ...pos, dir: sunDir(pos, site.north), site };
}
lampsOn() { return true; }
applyLightMode() {
const mode = this.lighting;
this.renderer.toneMapping = mode === 'tag' ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
this.renderer.toneMappingExposure = mode === 'tag' ? 1 : 1.05;
this.hemi.groundColor.set(mode === 'tag' ? '#e8e4dd' : '#b8aea0');   // Licht, das Boden und Wände zurückwerfen
this.sun.castShadow = mode === 'sonne';   // Schatten nur von der echten Sonne. Sonst gibt das Richtungslicht den Flächen nur verschiedene Helligkeit
const L = LIGHT[mode] || LIGHT.tag;
this.fill.intensity = L.f; this.fill.color.set(L.fc || '#e8efff'); this.shade.staerke(L.shade);
if (mode === 'sonne') {
const st = this.sunState(); const sl = skyLux(st.elevation); const s = Math.sin(Math.max(0, st.elevation) * Math.PI / 180);
this.hemi.intensity = 0.08 + 0.7 * s ** 0.6;
this.sun.intensity = 2.8 * (sl.direct / 90000) ** 0.8;
this.sun.color.set(kelvinToHex(Math.min(5800, Math.max(2000, 2000 + st.elevation * 110))));
this.scene.background.set(skyColor(st.elevation));
} else {
this.hemi.intensity = L.h; this.sun.intensity = L.s; this.sun.color.set(L.sc);
this.scene.background.set(L.bg);
}
this.lamps.setMode(L); this.werk.setStaerke(L.refl ?? 0.12 + this.hemi.intensity * 0.7); this.bands.setMode(mode); this.gaps.setMode(mode);
this.renderer.shadowMap.needsUpdate = true;
}

initFly() {
const FLY = ['w', 'a', 's', 'd', 'q', 'e', 'shift'];
const el = this.renderer.domElement;
el.addEventListener('pointerenter', () => { this.hover = true; });
el.addEventListener('pointerleave', () => { this.hover = false; });
window.addEventListener('keydown', (e) => {
if (this.walk || e.ctrlKey || e.metaKey || e.altKey) return;
if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
const k = e.key.toLowerCase();
if (!FLY.includes(k) || !this.keyActive()) return;
e.preventDefault(); this.flyKeys.add(k);
});
window.addEventListener('keyup', (e) => this.flyKeys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => this.flyKeys.clear());
}
flyStep(dt) {
const k = this.flyKeys;
if (!k.size) return;
if (!this.keyActive()) { k.clear(); return; }
const cam = this.camera;
const f = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0);
const s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
const u = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
if (!f && !s && !u) return;
const dist = cam.position.distanceTo(this.controls.target);
const sp = Math.max(1.5, dist * 0.8) * (k.has('shift') ? 3 : 1) * dt;   // Tempo wächst mit dem Abstand
const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd); fwd.y = 0;
if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
const d = fwd.multiplyScalar(f * sp).add(right.multiplyScalar(s * sp)); d.y += u * sp;
if (this.lastP && cam.position.y / M < (this.lastP.meta?.height || 250) + 20) {
const z = (cam.position.y + d.y) / M;
const P = collideCircle(this.lastP, { x: (cam.position.x + d.x) / M, y: (cam.position.z + d.z) / M }, 15, z - 10, z + 10);
d.x = P.x * M - cam.position.x; d.z = P.y * M - cam.position.z;
}
cam.position.add(d); this.controls.target.add(d);
if (cam.position.y < 0.15) { const c = 0.15 - cam.position.y; cam.position.y += c; this.controls.target.y += c; }
this.controls.update(); this.dirty();
}

startWalk(p, derived, at = null) {
if (this.walk) return;
const rooms = Object.values(derived.rooms);
let start = at;
if (!start) {
const r = rooms.sort((a, b) => b.area - a.area)[0];
const c = r ? r.center.reduce((s, q) => ({ x: s.x + q.x / r.center.length, y: s.y + q.y / r.center.length }), { x: 0, y: 0 }) : this.bounds(p);
start = { x: c.x ?? c.cx, y: c.y ?? c.cy };
}
this.walk = { yaw: 0, pitch: 0, keys: new Set(), x: start.x, y: start.y, eye: 160, z: groundAt(p, derived, start.x, start.y), saved: { pos: this.camera.position.clone(), target: this.controls.target.clone(), fov: this.camera.fov } };
this.controls.enabled = false;
this.camera.fov = 70; this.camera.near = 0.05; this.camera.updateProjectionMatrix();
const el = this.renderer.domElement;
const w = this.walk;
w.onKey = (e, down) => {
if (/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '')) return;
const k = e.key.toLowerCase();
if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) return;
e.preventDefault(); down ? w.keys.add(k) : w.keys.delete(k);
};
w.kd = (e) => w.onKey(e, true); w.ku = (e) => w.onKey(e, false);
window.addEventListener('keydown', w.kd); window.addEventListener('keyup', w.ku);
w.pd = (e) => { w.drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture?.(e.pointerId); };
w.pm = (e) => { if (!w.drag) return; w.yaw -= (e.clientX - w.drag.x) * 0.005; w.pitch = clamp(w.pitch - (e.clientY - w.drag.y) * 0.005, -1.2, 1.2); w.drag = { x: e.clientX, y: e.clientY }; this.applyWalk(); };
w.pu = () => { w.drag = null; };
el.addEventListener('pointerdown', w.pd); el.addEventListener('pointermove', w.pm); el.addEventListener('pointerup', w.pu);
this.applyWalk();
}
stopWalk() {
const w = this.walk;
if (!w) return;
const el = this.renderer.domElement;
window.removeEventListener('keydown', w.kd); window.removeEventListener('keyup', w.ku);
el.removeEventListener('pointerdown', w.pd); el.removeEventListener('pointermove', w.pm); el.removeEventListener('pointerup', w.pu);
this.camera.position.copy(w.saved.pos); this.controls.target.copy(w.saved.target);
this.camera.fov = w.saved.fov; this.camera.near = 0.1; this.camera.updateProjectionMatrix();
this.controls.enabled = true; this.controls.update();
this.walk = null;
this.dirty();
}
applyWalk() {
const w = this.walk;
this.camera.position.set(w.x * M, (w.z + w.eye) * M, w.y * M);
const dx = -Math.sin(w.yaw) * Math.cos(w.pitch); const dz = -Math.cos(w.yaw) * Math.cos(w.pitch);
this.camera.lookAt(this.camera.position.x + dx, this.camera.position.y + Math.sin(w.pitch), this.camera.position.z + dz);
this.dirty();
}
collide(P, r = 22) { return this.lastP ? collideCircle(this.lastP, P, r, 20, this.walk?.eye ?? 160) : P; }
ground(x, y) { return this.lastP ? groundAt(this.lastP, this.lastD, x, y) : 0; }
walkStep(dt) {
const w = this.walk;
const k = w.keys;
const gz = this.ground(w.x, w.y);
if (Math.abs(gz - w.z) > 0.05) { w.z += (gz - w.z) * Math.min(1, dt * 14); if (Math.abs(gz - w.z) < 0.05) w.z = gz; this.applyWalk(); }
if (!k.size) return;
const sp = (k.has('shift') ? 320 : 140) * dt;
const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
const s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
const turn = (k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0);
if (turn) w.yaw += turn * 1.6 * dt;
if (f || s) {
const fx = -Math.sin(w.yaw); const fy = -Math.cos(w.yaw);
const P = this.lastP ? walkMove(this.lastP, this.lastD, { x: w.x, y: w.y }, { x: w.x + (fx * f + -fy * s) * sp, y: w.y + (fy * f + fx * s) * sp }, 22, 20, w.eye) : { x: w.x, y: w.y };
w.x = P.x; w.y = P.y;
}
this.applyWalk();
}
dirty() { this.needs = true; }
resize() {
const w = Math.max(10, this.container.clientWidth);
const h = Math.max(10, this.container.clientHeight);
this.renderer.setSize(w, h);
this.camera.aspect = w / h;
this.camera.updateProjectionMatrix();
this.dirty();
}
bounds(p) {
const ns = Object.values(p.nodes);
if (!ns.length) return { cx: 200, cy: 150, size: 500 };
const xs = ns.map((n) => n.x);
const ys = ns.map((n) => n.y);
const x0 = Math.min(...xs); const x1 = Math.max(...xs);
const y0 = Math.min(...ys); const y1 = Math.max(...ys);
return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0, 300) };
}
fit(p, top = false) {
const b = this.bounds(p);
const s = (b.size * M);
this.controls.target.set(b.cx * M, 0.8, b.cy * M);
if (top) this.camera.position.set(b.cx * M + 0.001, s * 1.6 + 2, b.cy * M + 0.001);
else this.camera.position.set(b.cx * M + s * 0.6, s * 0.9 + 2, b.cy * M + s * 1.1);
this.controls.update();
this.dirty();
}
fitBox(box) {
const cx = ((box.x0 + box.x1) / 2) * M; const cy = ((box.y0 + box.y1) / 2) * M;
const s = Math.max(box.x1 - box.x0, box.y1 - box.y0, 200) * M;
this.controls.target.set(cx, 0.9, cy);
this.camera.position.set(cx + s * 0.75, s * 1.35 + 2, cy + s * 1.25);
this.controls.update();
this.dirty();
}
clear() {
for (const m of [...this.group.children]) { m.geometry?.dispose(); this.group.remove(m); }
for (const m of [...this.modelGroup.children]) { if (m.userData.leuchte) freeLeuchte(m); if (m.userData.regal) freeRegal(m); if (m.userData.pfette) freePurlins(m); this.modelGroup.remove(m); }
this.spiegel.leeren();
this.picker?.clear();
}
async addModel(id, buffer) {
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buffer.slice(0), '', res, rej));
const obj = gltf.scene;
obj.updateMatrixWorld(true);
this.werk.ankleiden(obj, id.startsWith('real-'));
const box = new THREE.Box3().setFromObject(obj);
const size = box.getSize(new THREE.Vector3());
const c = box.getCenter(new THREE.Vector3());
const pivot = new THREE.Group();          // Modell so verschieben, dass Mitte unten im Ursprung liegt
obj.position.set(-c.x, -box.min.y, -c.z);
const off = obj.position.clone();
pivot.add(obj);
this.models.set(id, { obj: pivot, off, size: { x: Math.max(size.x, 1e-6), y: Math.max(size.y, 1e-6), z: Math.max(size.z, 1e-6) } });
this.onModelsChanged?.();
return { w: size.x * 100, h: size.y * 100, d: size.z * 100 };
}
placeModel(it, base = 0) {
const m = this.models.get(geschlossenesModell(it)) || this.models.get(it.model);
if (!m) return false;
const open = it.open && this.models.get(offenesModell(it));   // geöffnete Ansicht: gleicher Ursprung und Maßstab wie geschlossen
const inst = (open || m).obj.clone(true);
inst.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !it.light && ![o.material].flat().some((q) => q.transparent || q.transmission > 0); } });
if (open) inst.children[0].position.copy(m.off);
this.werk.faerbe(this.lastP, it, inst, it.model);
if (it.light && it.on === false) this.werk.umfaerben(inst, { led: 'papier-weiss' });   // Spiegel mit Licht, ausgeschaltet
if (it.model.startsWith('real-')) this.spiegel.einrichten(inst);
const wrap = new THREE.Group();
wrap.add(inst);
inst.scale.set((it.w * M) / m.size.x, (it.h * M) / m.size.y, (it.d * M) / m.size.z);
wrap.position.set(it.x * M, (base + it.y0) * M, it.y * M);
wrap.rotation.y = -(it.rot * Math.PI) / 180;
this.modelGroup.add(wrap);
return true;
}
placeBau(p, it, base) {
const kamin = isKamin(it); let eigen = null;
if (kamin && !it.werk?.putz) { const mat = this.lib.three(p, kaminWand(p, it)?.mat || 'putz-weiss'); setBack(mat); eigen = { putz: mat }; }   // Schacht genau wie die Wand
const wie = wandRollen(it);   // eingeputzt: Werkstoff „wand“
if (wie.length) { const mat = this.werk.wieWand(this.lib.three(p, wandDahinter(p, it)?.mat || 'putz-weiss'), verlaufsBild()); eigen = { ...eigen, ...Object.fromEntries(wie.map((r) => [r, mat])) }; }
const g = baueMoebel(kamin ? kaminAnsicht(p, this.lastD, it, this.opts.roof) : it, { p, werk: this.werk, modelle: this.models, eigen });
if (!g) return false;
g.position.set(it.x * M, (base + (it.y0 || 0)) * M, it.y * M); g.rotation.y = -((it.rot || 0) * Math.PI) / 180;
this.spiegel.einrichten(g);
this.modelGroup.add(g); return true;
}
placeLeuchte(p, derived, it, base) {
const g = buildLeuchte(it, { on: this.lampsOn() && it.on !== false, kelvin: kelvinOf(it), slope: leuchteOf(it)?.ort === 'decke' ? ceilingOver(p, derived, it) : null,
farbe: p.palette || it.werk ? (c) => { const f = leuchtFlaeche(c); return f ? farbeVon(p, f, it) : c; } : null,
holz: (basis) => { const q = loese(p, leuchtHolz, it); return q ? this.werk.fuer(q, leuchtHolz, basis) : basis; } });
if (!g) return false;
g.scale.setScalar(M); g.position.set(it.x * M, (base + (it.y0 || 0)) * M, it.y * M); g.rotation.y = -((it.rot || 0) * Math.PI) / 180;
g.userData.leuchte = true; this.modelGroup.add(g); return true;
}
exportGLB() {
const root = new THREE.Group();
root.name = 'Raumplan';
for (const m of this.group.children) if (m.material.colorWrite !== false) root.add(m.clone());
for (const m of this.modelGroup.children) root.add(m.clone(true));
return new Promise((res, rej) => new GLTFExporter().parse(root, res, rej, { binary: true }));
}
update(p, derived, opts = {}) {
this.opts = { ...this.opts, ...opts };
this.lastP = p; this.lastD = derived;
this.clear();
this.lamps.update(p, derived); this.shade.update(p, derived);
this.applyLightMode();
const bb = this.bounds(p); const half = Math.max(8, bb.size * M * 0.75);
Object.assign(this.sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half });
this.sun.shadow.camera.updateProjectionMatrix();
this.placeSun(bb, half);
const batch = new Batch(); this.faces = []; this.palKeys = new Map();   // sichtbare Stücke der Wandflächen, siehe piece
this.wallDraw = [];   // Wände unter Dachfenstern, wie buildWall sie gezeichnet hat (für wallsToGlass)
this.underSky = new Set(this.opts.ceiling || this.opts.roof ? Object.values(p.skylights || {}).flatMap((sk) => skyWalls(p, derived, sk).map((w) => w.id)) : []);
const V = (x, y, z, u, v) => ({ x: x * M, y: y * M, z: z * M, u, v });
const degree = {};
for (const w of Object.values(p.walls)) if (!w.hidden) { degree[w.a] = (degree[w.a] || []).concat(w.id); degree[w.b] = (degree[w.b] || []).concat(w.id); }

for (const w of Object.values(p.walls)) this.buildWall(batch, p, derived, w, degree, V);
for (const d of Object.values(derived.rooms)) this.buildRoom(batch, p, d, V);

this.skyBoxes = buildSkylights(batch, p, derived, { roof: this.opts.roof });
wallsToGlass(this, batch, this.wallDraw, this.skyBoxes.tubes);
for (const it of Object.values(p.items)) {
const base = itemBase(p, derived, it);   // Untergrund: Raumboden, Podest oder Treppenstufe
if (isWalk(it)) { this.buildWalkItem(batch, it, base); continue; }
if (it.light && this.placeLeuchte(p, derived, it, base)) continue;
if (it.bau && this.placeBau(p, it, base)) continue;
if (it.model && this.placeModel(it, base)) continue;
if (it.cab) { this.buildCabinet(batch, it, base, p, derived); continue; }
if (it.regal) { const g = buildRegal(it, regalTop(p, derived, it), this.werk, p); g.scale.setScalar(M); g.position.set(it.x * M, (base + (it.y0 || 0)) * M, it.y * M); g.rotation.y = -((it.rot || 0) * Math.PI) / 180; this.modelGroup.add(g); continue; }
if (it.art === 'glas') { const g = buildGlasbruestung(it, this.werk, p); g.scale.setScalar(M); g.position.set(it.x * M, (base + (it.y0 || 0)) * M, it.y * M); g.rotation.y = -((it.rot || 0) * Math.PI) / 180; this.modelGroup.add(g); continue; }
const r = (it.rot * Math.PI) / 180;
const ax = { x: Math.cos(r), y: 0, z: Math.sin(r) };
const az = { x: -Math.sin(r), y: 0, z: Math.cos(r) };
batch.box(it.light && it.on !== false ? `licht:${bodyColor(kelvinOf(it))}` : planFarbe(p, it), { x: it.x * M, y: (base + it.y0 + it.h / 2) * M, z: it.y * M }, ax, { x: 0, y: 1, z: 0 }, az, it.w * M, it.h * M, it.d * M);
}
for (const e of Object.values(p.elec || {})) this.buildElec(batch, p, derived, e);
buildStrips(batch, p, derived, this.opts); this.bands.update(p, derived, this.opts);
if (this.opts.ceiling) buildGaps(this, batch, p, derived);
this.gaps.update(p, derived, this.opts);
buildSockel(batch, p, derived);
const mats = { hohl: new THREE.MeshStandardMaterial({ color: '#57514a', roughness: 1 }), shadowonly: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), skyglass: new THREE.MeshBasicMaterial({ name: 'himmel', color: this.lighting === 'tag' ? '#a9d8f5' : this.scene.background }), top: new THREE.MeshStandardMaterial({ color: '#dcd9d3', roughness: 1, side: THREE.DoubleSide }), edge: new THREE.MeshStandardMaterial({ color: '#e4e1db', roughness: 1, side: THREE.DoubleSide }), wood: new THREE.MeshStandardMaterial({ color: '#a8794a', roughness: 0.7 }), frame: new THREE.MeshStandardMaterial({ color: '#f5f5f2', roughness: 0.6 }), glass: new THREE.MeshStandardMaterial({ color: '#9ec7e6', transparent: true, opacity: 0.35, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }) };
mats.nischenglas = mats.glass.clone(); mats.nischenglas.userData.noLamps = true;   // Fenster in einer Trichter-Leibung: Der Spot davor zeichnete sonst seinen Kegel aufs Glas
mats.top.userData.noLamps = true;   // Schnittfläche der Wände: liegt über den Räumen, dort kommt kein Lampenlicht hin
const grund = (key) => {
let mat = mats[key];
if (!mat && key.startsWith('kante:')) mat = this.kantenMat(p, key.slice(6));
if (!mat && key.startsWith('#')) { this.itemMats = this.itemMats || new Map(); if (!this.itemMats.has(key)) this.itemMats.set(key, new THREE.MeshStandardMaterial({ color: key, roughness: 0.75 })); mat = this.itemMats.get(key); }
if (!mat && key.startsWith('licht:')) mat = new THREE.MeshBasicMaterial({ color: key.slice(6), toneMapped: false });   // Leuchtkörper
if (!mat && key.startsWith('front:')) mat = this.frontMaterial(key.slice(6));
if (!mat && key.startsWith('body:')) mat = this.frontMaterial(key.slice(5), true);
if (!mat && key.startsWith('tuer:')) mat = doorMaterial(key, this.werk, (this.lackMats ||= new Map()));
if (!mat && key.startsWith('aussen:')) mat = this.aussenMat(grund(key.slice(7)));
if (!mat && key.startsWith('bank:')) { const wahl = key.slice(5); const f = flaeche('bank', wahl.split('@')[0]); mat = this.werk.teil(p, { werk: { bank: wahl } }, f); }   // Fensterbank einer Trichter-Leibung
if (!mat && key.startsWith('sockel:')) mat = lackMaterial(key.slice(7), (this.lackMats ||= new Map()));
mat = mat || this.lib.three(p, key);
if (!key.startsWith('#') && !/^(front|body|licht|tuer|sockel|bank):/.test(key) && !['shadowonly', 'glass', 'nischenglas', 'skyglass', 'wood', 'frame'].includes(key)) setBack(mat);
return mat;
};
for (const [schluessel, g] of batch.groups) {
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
const pal = this.palKeys.get(schluessel); const key = pal?.basis || schluessel;
const f = pal ? pal.f : flaecheZu(key); const q = pal ? pal.q : f && loese(p, f, null);
const mat = q ? this.werk.fuer(q, f, grund(key)) : grund(key);
if (q?.tausch && !pal?.fertig && !key.startsWith('tuer:') && werkstoff(q.werk).bild) { geo.deleteAttribute('uv'); geo.copy(werkUV(geo, new THREE.Matrix4())); }
const mesh = new THREE.Mesh(geo, mat);
if (key === 'shadowonly') { mesh.castShadow = true; mesh.renderOrder = -1; } else if (['glass', 'nischenglas', 'skyglass'].includes(key)) mesh.renderOrder = 2; else if (key.startsWith('licht:')) mesh.castShadow = false; else { mesh.castShadow = true; mesh.receiveShadow = true; }
this.group.add(mesh);
}
const beams = buildPurlins(derived, this.werk, (k) => { const f = k !== 'dunkel' && pfettenFlaeche(k); return f ? this.werk.teil(p, null, f) : this.werk.material(k); }); if (beams) this.modelGroup.add(beams);   // auch bei ausgeblendeter Decke zu sehen
this.lamps.attach(this.group); this.lamps.attach(this.modelGroup);   // vor dem Dach: seine Außenseite bekommt kein Lampenlicht
this.buildRoof(p, derived, degree);
this.buildHeat(p, derived);
this.picker.build(p, derived);
this.nachAufbau?.();   // Echtes Licht (echtlicht.js)
this.dirty();
}

buildCabinet(batch, it, base, p, derived) {
const r = (it.rot * Math.PI) / 180;
const ax = { x: Math.cos(r), y: 0, z: Math.sin(r) };
const ay = { x: 0, y: 1, z: 0 };
const az = { x: -Math.sin(r), y: 0, z: Math.cos(r) };
const fkey = `front:${it.cab.front || 'eiche'}`;
const top = it.cab.full ? cabinetTop(p, derived, it) : null;   // raumhoch: Oberkante folgt der Decke (Dachschräge)
const W = (lx, y, lz) => ({ x: (it.x + ax.x * lx + az.x * lz) * M, y: (base + (it.y0 || 0) + y) * M, z: (it.y + ax.z * lx + az.z * lz) * M });
const front = it.cab.front || 'eiche'; const ff = frontFlaeche(front); const wahl = ff && loese(p, ff, it);
const furnier = wahl?.tausch ? werkstoff(wahl.werk).bild : frontDef(it.cab.front).furnier;
const palTeil = (basis, f, fertig = false) => { const q = f && loese(p, f, it); if (!q) return basis; const k = `pal|${basis}|${f.id}|${q.werk}|${q.tausch}|${q.ton}`; this.palKeys.set(k, { basis, f, q, fertig }); return k; };
const lokal = (v) => { const dx = v.x / M - it.x; const dz = v.z / M - it.y; return [dx * ax.x + dz * ax.z, v.y / M - base - (it.y0 || 0), dx * az.x + dz * az.z]; };
const mitFurnier = (q) => {
const b = Object.create(batch);
b.poly = (key, pts, n) => {
const nx = n[0] * ax.x + n[2] * ax.z; const nz = n[0] * az.x + n[2] * az.z;
const face = Math.abs(n[1]) > Math.hypot(nx, nz) ? 'y' : Math.abs(nx) > Math.abs(nz) ? 'x' : 'z';
const at = pts.map(lokal); const [mx, my, mz] = [0, 1, 2].map((k) => at.reduce((s, c) => s + c[k], 0) / at.length);
const fuge = q.key === 'body' ? face === 'z' && nz > 0 : face === 'x' ? Math.abs(mx) < it.w / 2 - 0.5 : face === 'y' && my > 1 && my < (q.wedge ? q.top(mx, mz) : it.h) - 1;
if (fuge) { batch.poly(palTeil('#6f5d47', frontFuge(front)), pts, n); return; }
const teil = q.key === 'body' && face === 'z' ? { ...q, door: furnierBahn(it, mx) } : q;
batch.poly(key, pts.map((v, i) => {
const [u, w] = furnierUV(teil, face, ...at[i]);
return { x: v.x, y: v.y, z: v.z, u: (u * M) / WERK_UV, v: (w * M) / WERK_UV };
}), n);
};
return b;
};
for (const q of cabinetParts(it, top)) {
const key = q.key === 'handle' ? palTeil('#9aa0a6', griffFlaeche) : palTeil(q.key === 'front' ? fkey : `body:${front}`, ff, !!furnier);
const ziel = furnier && q.key !== 'handle' ? mitFurnier(q) : batch;
if (q.wedge) {
const n = Math.max(1, Math.ceil((q.x1 - q.x0) / 4));
const nrm = (a, b, c) => { const u = [b.x - a.x, b.y - a.y, b.z - a.z]; const v = [c.x - a.x, c.y - a.y, c.z - a.z]; const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; return m[1] < 0 ? m.map((t) => -t) : m; };
const nz = [az.x, 0, az.z]; const nx = [ax.x, 0, ax.z];
for (let k = 0; k < n; k++) {
const xa = q.x0 + ((q.x1 - q.x0) * k) / n; const xb = q.x0 + ((q.x1 - q.x0) * (k + 1)) / n;
const T = (x, z) => Math.max(q.yb + 0.5, q.top(x, z));
const tfa = T(xa, q.z1); const tfb = T(xb, q.z1); const tba = T(xa, q.z0); const tbb = T(xb, q.z0);
ziel.poly(key, [W(xa, q.yb, q.z1), W(xb, q.yb, q.z1), W(xb, tfb, q.z1), W(xa, tfa, q.z1)], nz);
ziel.poly(key, [W(xb, q.yb, q.z0), W(xa, q.yb, q.z0), W(xa, tba, q.z0), W(xb, tbb, q.z0)], nz.map((t) => -t));
const A = W(xa, tba, q.z0); const B = W(xb, tbb, q.z0); const C = W(xb, tfb, q.z1); const D = W(xa, tfa, q.z1);
ziel.poly(key, [A, B, C, D], nrm(A, B, C));
if (k === 0) ziel.poly(key, [W(xa, q.yb, q.z0), W(xa, q.yb, q.z1), W(xa, tfa, q.z1), W(xa, tba, q.z0)], nx.map((t) => -t));
if (k === n - 1) ziel.poly(key, [W(xb, q.yb, q.z1), W(xb, q.yb, q.z0), W(xb, tbb, q.z0), W(xb, tfb, q.z1)], nx);
}
continue;
}
const c = { x: (it.x + ax.x * q.x + az.x * q.z) * M, y: (base + (it.y0 || 0) + q.y) * M, z: (it.y + ax.z * q.x + az.z * q.z) * M };
ziel.box(key, c, ax, ay, az, q.w * M, q.h * M, q.d * M);
}
}

frontMaterial(id, body = false) {
const { furnier } = frontDef(id);
if (furnier) return this.werk.material(furnier);
this.frontMats = this.frontMats || new Map();
const k = `${id}|${body ? 1 : 0}`;
if (!this.frontMats.has(k)) {
const def = frontDef(id);
const tex = new THREE.CanvasTexture(drawWood(def));
tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
tex.repeat.set(100 / TEXTURE_CM, 100 / TEXTURE_CM);   // uv in Metern
const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0 });
if (body) m.color.set('#bbbbbb');   // Korpus etwas dunkler als die Front
this.frontMats.set(k, m);
}
return this.frontMats.get(k);
}

wallFrame(p, w, degree) {
const A = p.nodes[w.a];
const B = p.nodes[w.b];
const len = wallLen(p, w);
const ux = (B.x - A.x) / len;
const uy = (B.y - A.y) / len;
const nL = { x: -uy, y: ux };
const th = w.thick / 2;
const endShift = (nid, away) => {
const ids = degree[nid];
if (ids.length === 1) return (s) => { void s; return -th; };   // freies Ende: bündig über den Knoten hinaus
if (ids.length > 2) return () => -SEAM;
const o = p.walls[ids.find((i) => i !== w.id)];
const other = o.a === nid ? p.nodes[o.b] : p.nodes[o.a];
const N = p.nodes[nid];
const l = Math.hypot(other.x - N.x, other.y - N.y) || 1;
const bx = (other.x - N.x) / l; const by = (other.y - N.y) / l;
const cr = away.x * by - away.y * bx;
if (Math.abs(cr) < 0.05) return () => -SEAM;   // gerade weiter bzw. Rückfalte
const k = ((away.x * ux + away.y * uy) * (o.thick / 2 + th * (away.x * bx + away.y * by))) / (cr * th);   // Schnittpunkt mit der Kante der anderen Wand
const lim = Math.max(w.thick, o.thick) * 3;
return (s) => {
return Math.max(-lim, Math.min(lim, s * k)) - 0.1;   // minimal überlappen, sonst blitzt es in den Ecken
};
};
const sh0 = endShift(w.a, { x: ux, y: uy });
const sh1 = endShift(w.b, { x: -ux, y: -uy });
const lo = (s) => Math.min(sh0(s), len / 2 - 0.5);
const hi = (s) => Math.max(len - sh1(s), len / 2 + 0.5);
return { A, len, ux, uy, nL, th, lo, hi };
}

buildWall(batch, p, derived, w, degree, V) {
if (w.hidden) { this.divider(batch, p, derived, w, V); return; }
const { A, len, ux, uy, nL, th, lo, hi } = this.wallFrame(p, w, degree);

const { base: base0, open: oz } = wallZ(derived, w);
const base = w.z0 > 0 ? Math.max(base0, oz + w.z0) : base0;                      // schwebende Wand: Unterkante vom Boden
const kante = this.stufenkante(batch, p, derived, w, degree, V); if (kante) batch = kante.batch;   // reine Stufenkante: oben liegt der Boden
const top = (t) => (kante ? oz + 0.2 : w.height > 0 ? Math.max(base + 1, oz + w.height) : wallTopAt(p, derived, w, clamp(t, 0, len)));   // eigene Oberkante vom Boden   // Unterkante und Bezugshöhe für Türen/Fenster (Höhenstufen)
const ops = Object.values(p.openings).filter((o) => o.wallId === w.id).sort((a, b) => a.pos - b.pos);
let end = 0;
const list = [];
for (const o of ops) {
const g = derived.leibungen?.[o.id];   // Trichter: im Raum breiter als das Fenster
const t0 = Math.max(g ? g.pos - g.sl : o.pos, end);
const t1 = Math.min(len, g ? g.pos + g.W + g.sr : o.pos + o.width);
if (t1 - t0 < 5) continue;
end = t1;
list.push({ o, t0, t1, g });
}
for (const l of einbauLoecher(p, derived, w)) if (!list.some((q) => l.t0 < q.t1 && q.t0 < l.t1)) list.push({ o: { kind: 'einbau' }, ...l });   // ausgeschnitten für Schubladen im Podest
const set = new Set([0, len, ...(w.height > 0 ? [] : topBreaks(p, derived, w))]);
const z = {}; for (const k of ['L', 'R']) z[k] = floorZ(derived.rooms[derived.wallSides[w.id]?.[k]]?.room);   // Boden vor der Fläche: ab hier zählt die Fliesenhöhe
for (const l of list) { set.add(l.t0); set.add(l.t1); }
const ts = [...set].sort((a, b) => a - b).filter((t, i, arr) => i === 0 || t - arr[i - 1] > 0.2);

const P3 = (t, off, y) => {
const tt = t <= 0.001 ? lo(off) : t >= len - 0.001 ? hi(off) : t;
return V(A.x + ux * tt + nL.x * off, y, A.y + uy * tt + nL.y * off);
};
const topOf = (o, nid) => (o.height > 0 ? wallZ(derived, o).open + o.height : wallTopAt(p, derived, o, o.a === nid ? 0 : wallLen(p, o)));
const nextAt = (nid) => (openEnd(p, w, nid, degree) ? [straightOn(p, w, nid)] : degree[nid].filter((id) => id !== w.id).map((id) => p.walls[id]));
const cutAt = (nid) => {
const next = nextAt(nid);
if (next.some((o) => !o || (o.height || 0) !== (w.height || 0) || (o.z0 || 0) !== (w.z0 || 0))) return -Infinity;
if ([w, ...next].some((q) => Object.values(p.openings).some((x) => x.wallId === q.id && (q.a === nid ? x.pos < 0.5 : x.pos + x.width > wallLen(p, q) - 0.5)))) return -Infinity;
return Math.min(...next.map((o) => topOf(o, nid)));
};
const cut = [cutAt(w.a), cutAt(w.b)];
const stirn = [w.a, w.b].map((nid) => stirnSeiten(p, w, nid));
const low = [w.a, w.b].map((nid, i) => (Number.isFinite(cut[i]) ? Math.max(...nextAt(nid).map((o) => wallZ(derived, o).base)) : -Infinity));   // beginnt das nächste Stück höher (Bodenstufe), ist die Stirnfläche bis dorthin zu sehen
const lift = (t, off) => { if (w.height > 0) return kante ? kante.lift(off) : 0; const q = P3(t, off, 0); return (wallTopFace(derived, w, q.x / M, q.z / M) ?? top(t)) - top(t); };   // unter Schrägen ist die Oberkante quer zur Wand schräg
const pat = wallPattern(p, w, (q) => [...(q.height > 0 ? [] : topBreaks(p, derived, q)), ...Object.values(p.openings).filter((o) => o.wallId === q.id).flatMap((o) => [o.pos, o.pos + o.width])], (q) => this.wallFrame(p, q, degree));   // Fliesen laufen über eine Teilung durch einen Raumteiler hinweg weiter
if (!kante && this.underSky.has(w.id)) {   // Stücke, die bis an die Decke reichen (ohne Durchgänge), laufen unter einem Dachfenster weiter
const reach = list.filter((l) => l.o.kind === 'open').reduce((rs, l) => rs.flatMap(([a, b]) => [[a, Math.min(b, l.t0)], [Math.max(a, l.t1), b]].filter(([x, y]) => y - x > 0.5)), wallReach(p, derived, w));
this.wallDraw.push({ w, A, len, ux, uy, nL, th, lo, hi, z, u0: pat.u0, reach });
}
const lintel = (t, h) => { const { L, R } = derived.wallSides[w.id] || {}; return w.height > 0 || !L || !R ? h : Math.min(h, ...[L, R].map((r) => ceilingAt(derived, r, A.x + ux * t, A.y + uy * t))); };
const zu = (q) => isNiche(q?.o) || !!q?.g;
const opAt = (i) => { const mid = (ts[i] + ts[i + 1]) / 2; return list.find((l) => mid > l.t0 && mid < l.t1); };
for (let i = 0; i < ts.length - 1; i++) {
const t0 = ts[i];
const t1 = ts[i + 1];
const h0 = top(t0);
const h1 = top(t1);
const op = opAt(i);
const side = (j) => { const q = opAt(j); return q === op || (!op && zu(q)) || (!q && zu(op)) ? Infinity : -Infinity; };   // neben Türen und Fenstern liegt die Laibung frei, neben Nischen und Trichtern nicht
const ends = { cut0: i ? side(i - 1) : cut[0], cut1: i < ts.length - 2 ? side(i + 1) : cut[1], low0: i ? -Infinity : low[0], low1: i < ts.length - 2 ? -Infinity : low[1], stirn0: i ? null : stirn[0], stirn1: i < ts.length - 2 ? null : stirn[1] };
if (isNiche(op?.o)) { nische3d(this, batch, p, derived, w, t0, t1, { base, floating: base > base0, z, pat, h0, h1, lift, ...ends }, P3, th, nL, len, op.o, oz, surfaceKey); continue; }
if (op?.g) { leibung3d(this, batch, p, w, op.o, t0, t1, { base, floating: base > base0, z, pat, h0, h1, lift, ...ends }, P3, th, nL, len, op.g, surfaceKey); continue; }
const pieces = [];
if (!op) pieces.push({ b0: base, b1: base, u0: h0, u1: h1, lift });
else if (op.o.kind === 'einbau') {
if (op.z0 > base + 0.01) pieces.push({ b0: base, b1: base, u0: op.z0, u1: op.z0 });
if (op.z1 < Math.max(h0, h1)) pieces.push({ b0: op.z1, b1: op.z1, u0: h0, u1: h1, lift });
} else if (op.o.kind !== 'open') {
const sill = oz + (op.o.kind === 'door' ? 0 : op.o.sill);
const head = Math.min(sill + op.o.height, Math.min(h0, h1) - 3);
if (sill > base) pieces.push({ b0: base, b1: base, u0: sill, u1: sill });
if (head < Math.max(h0, h1)) pieces.push({ b0: head, b1: head, u0: h0, u1: h1, lift });
} else {
if (oz > base) pieces.push({ b0: base, b1: base, u0: oz, u1: oz });
const l0 = lintel(t0, h0); const l1 = lintel(t1, h1); if (h0 - l0 > 0.5 || h1 - l1 > 0.5) pieces.push({ b0: l0, b1: l1, u0: h0, u1: h1, lift });
}
for (const pc of pieces) this.piece(batch, p, w, t0, t1, { ...pc, base, floating: base > base0, z, pat, ...ends, lip: this.underSky.has(w.id) ? 0.2 : 0 }, P3, th, nL, len);
}
if (w.height > 0) {   // unter dem Dach läuft die Decke jedes Raums bis zur Wandachse (wie am Raumteiler), sonst steht ein Wandstück bis zur höheren Decke
if (derived.roof) this.ceilingStep(batch, p, derived, w, V); else if (this.opts.ceiling) this.apron(batch, p, derived, w, P3, th, nL);
}
if (base > base0) this.threshold(batch, p, derived, w, 0, len, V, Math.max(0, ...[...degree[w.a], ...degree[w.b]].map((id) => (p.walls[id].thick - w.thick) / 2)));   // unter der schwebenden Wand läuft der Boden durch
for (const l of list) if (l.o.kind !== 'window' && l.o.kind !== 'einbau' && !isNiche(l.o)) this.threshold(batch, p, derived, w, l.t0, l.t1, V);
for (const l of list) if (l.o.kind !== 'einbau' && !l.g) this.fixture(batch, p, l, A, ux, uy, nL, th, V, len, top, oz, derived.wallSides[w.id]?.L || !derived.wallSides[w.id]?.R ? 1 : -1);
}

stufenkante(batch, p, derived, w, degree, V) {
if (!(w.height > 0 && w.height <= KANTE) || w.z0 > 0) return null;
const s = derived.wallSides[w.id] || {}; const L = derived.rooms[s.L]?.room; const R = derived.rooms[s.R]?.room; if (!L && !R) return null;
const { A, len, ux, uy, nL, th, lo, hi } = this.wallFrame(p, w, degree);
const zL = L ? floorZ(L) : -Infinity; const zR = R ? floorZ(R) : -Infinity; const z = Math.max(zL, zR);
const at = (t, off) => { const tt = t ? hi(off) : lo(off); return V(A.x + ux * tt + nL.x * off, z + 0.2, A.y + uy * tt + nL.y * off); };
for (const [off, eigen] of [[th, L], [-th, R]]) {
const r = zL === zR ? eigen : zL > zR ? L : R; const o = off + Math.sign(off) * UEBER;   // steht 2 mm über die Wandflächen
batch.poly(`kante:${surfaceKey(r.floor?.mat || 'default', r.floor?.layout, r.floor?.turn)}`, [at(0, o), at(len, o), at(len, 0), at(0, 0)], [0, 1, 0]);
}
const ohne = Object.create(batch); ohne.poly = (key, pts, n) => { if (!(n?.[1] > 0.5)) batch.poly(key, pts, n); };
return { batch: ohne, lift: (off) => (off && (off > 0 ? zL : zR) === z ? -5 : 0) };
}

kantenMat(p, key) {
const q = this.lib.three(p, key); const cache = (this.kantenMats ||= new WeakMap());
if (!cache.has(q)) cache.set(q, new THREE.MeshStandardMaterial({ map: q.map, color: q.color, roughness: q.roughness, metalness: q.metalness, side: q.side, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 0 }));
return cache.get(q);
}

aussenMat(q) {
const cache = (this.aussenMats ||= new WeakMap());
if (!cache.has(q)) { const m = new THREE.MeshStandardMaterial({ map: q.map, color: q.color, roughness: q.roughness, metalness: q.metalness, side: q.side }); m.userData.noLamps = true; cache.set(q, m); }
return cache.get(q);
}

apron(batch, p, derived, w, P3, th, nL) {
const { L, R } = derived.wallSides[w.id] || {}; if (!L || !R) return;
const h = (t, off, pick) => { const q = P3(t, off, 0); return pick(...[L, R].map((r) => ceilingAt(derived, r, q.x / M, q.z / M))); };
const ts = topBreaks(p, derived, w);
for (let i = 0; i < ts.length - 1; i++) {
const [a, b] = [ts[i], ts[i + 1]]; const lo = (t, off) => h(t, off, Math.min); const hi = (t, off) => h(t, off, Math.max);
if (Math.max(hi(a, 0) - lo(a, 0), hi(b, 0) - lo(b, 0)) < 0.5) continue;
for (const [k, off] of [['L', th], ['R', -th]]) batch.poly(w.sides[k].mat, [P3(a, off, lo(a, off)), P3(b, off, lo(b, off)), P3(b, off, hi(b, off)), P3(a, off, hi(a, off))], [nL.x * Math.sign(off), 0, nL.y * Math.sign(off)]);
batch.poly('edge', [P3(a, th, lo(a, th)), P3(b, th, lo(b, th)), P3(b, -th, lo(b, -th)), P3(a, -th, lo(a, -th))], [0, -1, 0]);
}
}

divider(batch, p, derived, w, V) {
const { L, R } = derived.wallSides[w.id] || {}; if (!L || !R) return;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1; const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const at = (t, y) => V(A.x + ux * t, y, A.y + uy * t);
const zL = floorZ(derived.rooms[L].room); const zR = floorZ(derived.rooms[R].room);
if (zL !== zR) { const s = zL > zR ? -1 : 1; const lo = Math.min(zL, zR); const hi = Math.max(zL, zR) + 0.2; batch.poly('edge', [at(0, lo), at(len, lo), at(len, hi), at(0, hi)], [-uy * s, 0, ux * s]); }
this.ceilingStep(batch, p, derived, w, V);
}

ceilingStep(batch, p, derived, w, V) {
const { L, R } = derived.wallSides[w.id] || {}; if (!L || !R || (!this.opts.ceiling && this.lighting !== 'sonne')) return;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1; const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const at = (t, y, z) => V(A.x + ux * t, y, A.y + uy * t, t * M, (y - z) * M);
const zL = floorZ(derived.rooms[L].room); const zR = floorZ(derived.rooms[R].room);
for (const q of ceilingSteps(p, derived, w, stepSpan(p, derived, w))) {   // Oberfläche wie die Wandseite des höheren Teils
const side = w.sides[q.side]; const z = q.side === 'L' ? zL : zR; const s = q.side === 'L' ? 1 : -1; const n = [-uy * s, 0, ux * s];
const quad = [{ t: q.t0, y: q.lo[0] - 0.3 }, { t: q.t1, y: q.lo[1] - 0.3 }, { t: q.t1, y: q.hi[1] - 0.3 }, { t: q.t0, y: q.hi[0] - 0.3 }];
const parts = !this.opts.ceiling ? [['shadowonly', quad]] : side.tile && side.tileTo > 0 ? [[surfaceKey(side.tile, side.layout, side.turn), clipY(quad, z + side.tileTo, true)], [side.mat, clipY(quad, z + side.tileTo, false)]] : [[side.mat, quad]];
for (const [key, poly] of parts) if (poly.length >= 3) batch.poly(key, poly.map((c) => at(c.t, c.y, z)), n);
}
}

threshold(batch, p, derived, w, t0, t1, V, over = 0) {
const sides = derived.wallSides[w.id] || {};
const L = derived.rooms[sides.L]?.room; const R = derived.rooms[sides.R]?.room;
if (!L && !R) return;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len; const th = w.thick / 2;
const at = (t, off, y) => { const x = A.x + ux * t - uy * off; const z = A.y + uy * t + ux * off; return V(x, y, z, x * M, z * M); };
const zL = L ? floorZ(L) : -Infinity; const zR = R ? floorZ(R) : -Infinity;
const z = Math.max(zL, zR);
const strip = (r, o0, o1) => batch.poly(surfaceKey(r.floor?.mat || 'default', r.floor?.layout, r.floor?.turn), [at(t0, o0, z + 0.2), at(t1, o0, z + 0.2), at(t1, o1, z + 0.2), at(t0, o1, z + 0.2)], [0, 1, 0]);
if (L && R && zL === zR) { strip(R, -th - over, 0); strip(L, 0, th + over); return; }   // gleiche Höhe: jeder Belag bis zur Wandmitte
strip(zL >= zR ? L : R, -th, th);
}

piece(batch, p, w, t0, t1, pc, P3, th, nL, len) {
const nR = { x: -nL.x, y: -nL.y };
const U = (t, off) => (t === t0 ? Math.max(pc.b0, pc.u0 + (pc.lift?.(t, off) || 0)) : Math.max(pc.b1, pc.u1 + (pc.lift?.(t, off) || 0)));
for (const [sideKey, off, nrm] of [['L', th, nL], ['R', -th, nR]]) {
const quad = [{ t: t0, y: pc.b0 }, { t: t1, y: pc.b1 }, { t: t1, y: U(t1, off) }, { t: t0, y: U(t0, off) }];
const f = { wallId: w.id, side: sideKey, quad, nrm, z: pc.z[sideKey], base: pc.base, u: (t) => (t < 0.001 || t > len - 0.001 ? pc.pat.end(clamp(t, 0, len), off) : t + pc.pat.u0), P: (t, y) => P3(t, off, y) };
this.faces.push(f); this.paintFace(batch, w.sides[sideKey], f);
}
const ux = -nL.y; const uy = nL.x;
const c0 = Math.max(pc.b0, pc.cut0); const c1 = Math.max(pc.b1, pc.cut1);   // Reststück über einem niedrigeren Nachbarn: neutral, sonst blitzt die Raumfarbe außen durch
for (const [sideKey, off] of [['L', th], ['R', -th]]) {
const kante = (s) => (s.tile && s.tileTo > 0 && pc.z[sideKey] + s.tileTo >= Math.min(pc.u0, pc.u1) - 0.1 ? surfaceKey(s.tile, s.layout, s.turn) : this.lib.def(p, s.mat).type === 'color' ? s.mat : 'edge');
const edge = kante(w.sides[sideKey]); const [e0, e1] = [pc.stirn0, pc.stirn1].map((st) => (st ? kante(st[sideKey]) : edge));   // Stirnflächen an den Wandenden
const rim = off - Math.sign(off) * (pc.lip || 0);   // unter einem Dachfenster läuft die Wandfläche weiter: Oberkante zurücksetzen, sonst blitzt sie dort durch
if (!pc.noTop) batch.poly(w.height > 0 ? edge : 'top', [P3(t0, rim, U(t0, off)), P3(t1, rim, U(t1, off)), P3(t1, 0, U(t1, 0)), P3(t0, 0, U(t0, 0))], [0, 1, 0]);
if (!pc.noBottom && (pc.b0 > pc.base || pc.b1 > pc.base || (pc.floating && pc.b0 === pc.base))) batch.poly(edge, [P3(t0, off, pc.b0), P3(t1, off, pc.b1), P3(t1, 0, pc.b1), P3(t0, 0, pc.b0)], [0, -1, 0]);
for (const [t, b, l, k] of [[t0, pc.b0, pc.low0, -1], [t1, pc.b1, pc.low1, 1]]) if (l > b + 0.01) batch.poly('edge', [P3(t, off, b), P3(t, 0, b), P3(t, 0, l), P3(t, off, l)], [ux * k, 0, uy * k]);
if (c0 < pc.u0 - 0.01) batch.poly(Number.isFinite(pc.cut0) ? 'edge' : e0, [P3(t0, off, c0), P3(t0, 0, c0), P3(t0, 0, U(t0, 0)), P3(t0, off, U(t0, off))], [-ux, 0, -uy]);
if (c1 < pc.u1 - 0.01) batch.poly(Number.isFinite(pc.cut1) ? 'edge' : e1, [P3(t1, off, c1), P3(t1, 0, c1), P3(t1, 0, U(t1, 0)), P3(t1, off, U(t1, off))], [ux, 0, uy]);
}
}

paintFace(batch, side, f, out = 0) {
const parts = []; const quad = f.quad.map((q, i) => ({ t: q.t + (i === 1 || i === 2 ? 0.1 : -0.1), y: q.y }));   // Stücke überlappen minimal, sonst blitzt es an den Nähten
if (side.tile && side.tileTo > 0) {
const lo = clipY(quad, f.z + side.tileTo, true);
const hi = clipY(quad, f.z + side.tileTo, false);
if (lo.length >= 3) parts.push([surfaceKey(side.tile, side.layout, side.turn), lo]);
if (hi.length >= 3) parts.push([side.mat, hi]);
} else parts.push([side.mat, quad]);
for (const [key, poly] of parts) {
batch.poly(key, poly.map((q) => { const v = f.P(q.t, q.y); return { x: v.x + f.nrm.x * out * M, y: v.y, z: v.z + f.nrm.y * out * M, u: f.u(q.t) * M, v: (q.y - f.z) * M }; }), [f.nrm.x, 0, f.nrm.y]);
}
}
facePreview(faces, sideOf) {
const batch = new Batch(); for (const f of faces) this.paintFace(batch, sideOf(f), f, 0.3);
return [...batch.groups].map(([key, g]) => {
const geo = new THREE.BufferGeometry(); for (const [name, arr, n] of [['position', g.pos, 3], ['normal', g.nor, 3], ['uv', g.uv, 2]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(arr, n));
const m = new THREE.Mesh(geo, this.lib.three(this.lastP, key)); m.receiveShadow = true; this.lamps.attach(m); return m;
});
}

fixture(batch, p, l, A, ux, uy, nL, th, V, len, top, oz = 0, inside = 1) {
const { o, t0, t1 } = l;
const v = (x, y, z) => ({ x: x * M, y: y * M, z: z * M });
const ax = v(ux, 0, uy); ax.x /= M; ax.y /= M; ax.z /= M;
const ex = { x: ux, y: 0, z: uy };
const ey = { x: 0, y: 1, z: 0 };
const ez = { x: nL.x, y: 0, z: nL.y };
const at = (t) => ({ x: A.x + ux * t, z: A.y + uy * t });
const wd = t1 - t0;
if (o.kind === 'window') {
const sill = oz + o.sill;
const head = Math.min(sill + o.height, Math.min(top(t0), top(t1)) - 3);
const h = head - sill;
if (h < 5) return;
for (const q of windowParts(o, wd, h)) { const c = at(t0 + q.t); const z = q.z * inside; batch.box(q.key, { x: (c.x + ez.x * z) * M, y: (sill + q.y) * M, z: (c.z + ez.z * z) * M }, ex, ey, ez, q.sx * M, q.sy * M, q.sz * M); }
} else if (openingType(o) === 'slide') {   // zwei Glasflügel, leicht versetzt hintereinander
const h = Math.min(oz + o.height, Math.min(top(t0), top(t1)) - 3) - oz;
if (h < 5) return;
const f = 5; const lap = Math.min(4, wd / 8); const m = (t0 + t1) / 2;
for (const [a, b, off] of [[t0, m + lap, 3], [m - lap, t1, -3]]) {
const bx = (key, t, y, sx, sy, sz) => { const c = at(t); batch.box(key, { x: (c.x + ez.x * off) * M, y: (oz + y) * M, z: (c.z + ez.z * off) * M }, ex, ey, ez, sx * M, sy * M, sz * M); };
const c = (a + b) / 2; const bw = b - a;
bx('glass', c, h / 2, bw, h, 0.6);
bx('frame', c, f / 2, bw, f, 4); bx('frame', c, h - f / 2, bw, f, 4);
bx('frame', a + f / 2, h / 2, f, h, 4); bx('frame', b - f / 2, h / 2, f, h, 4);
}
} else if (o.kind === 'door') {
const head = Math.min(oz + o.height, Math.min(top(t0), top(t1)) - 3);
if (finishOf(o)) { buildDoor(batch, p, o, { t0, t1, oz, head, above: Math.min(ZARGE.breite, Math.min(top(t0), top(t1)) - head), A, ux, uy, nL, th }); return; }
const sw = o.swing >= 0 ? 1 : -1;
const c = at((t0 + t1) / 2);
const off = sw * (th - 3);
batch.box('wood', { x: (c.x + ez.x * off) * M, y: ((oz + head) / 2) * M, z: (c.z + ez.z * off) * M }, ex, ey, ez, (wd - 2) * M, (head - oz) * M, 4 * M);
}
void th; void len; void V;
}

buildElec(batch, p, derived, e) {
const ey = { x: 0, y: 1, z: 0 };
const W = '#f7f7f5'; const DK = '#2b2b2b'; const glow = e.on === false ? '#fff2c4' : `licht:${bodyColor(kelvinOf(e))}`;
if (isCeiling(e)) {
const rid = roomAt(derived, e);
const h = rid ? ceilingAt(derived, rid, e.x, e.y) : 250;
const ex = { x: 1, y: 0, z: 0 }; const ez = { x: 0, y: 0, z: 1 };
if (e.kind === 'lampCeiling') batch.box(glow, { x: e.x * M, y: (h - 1.5) * M, z: e.y * M }, ex, ey, ez, 22 * M, 3 * M, 22 * M);
return;
}
const pl = elecPlace(p, e);
const ez0 = derived ? wallZ(derived, p.walls[e.wallId]).open : 0;
const ex = { x: pl.u.x, y: 0, z: pl.u.y };
const ez = { x: pl.n.x, y: 0, z: pl.n.y };
const at = (off, up, out, sx, sy, sz, key) => batch.box(key, { x: (pl.x + pl.u.x * off + pl.n.x * out) * M, y: (e.y + ez0 + up) * M, z: (pl.y + pl.u.y * off + pl.n.y * out) * M }, ex, ey, ez, sx * M, sy * M, sz * M);
const k = e.kind;
const cnt = { socket2: 2, socket3: 3 }[k] || 1;
if (k.startsWith('socket')) {
at(0, 0, 0.6, 8.6 * cnt, 8.6, 1.2, W);
for (let i = 0; i < cnt; i++) { const o = (i - (cnt - 1) / 2) * 8.6; at(o - 1.1, 0, 1.3, 1, 1, 0.4, DK); at(o + 1.1, 0, 1.3, 1, 1, 0.4, DK); }
if (k === 'socketDrehstrom') at(0, 0, 1.3, 3, 3, 0.5, '#c0392b');
} else if (k === 'switch' || k === 'switchChange' || k === 'dimmer' || k === 'switchSeries') {
at(0, 0, 0.5, 8.6, 8.6, 1, W);
if (k === 'switchSeries') { at(-1.6, 0, 1.2, 3, 5.5, 0.8, '#ebe9e3'); at(1.6, 0, 1.2, 3, 5.5, 0.8, '#ebe9e3'); }
else if (k === 'dimmer') at(0, 0, 1.3, 3.4, 3.4, 1.4, '#6b6b6b');
else at(0, 0, 1.1, 5.4, 5.4, 0.7, '#ebe9e3');
} else if (k === 'lampWall') {
at(0, 0, 4, 14, 14, 8, glow);
} else if (k === 'data' || k === 'tv') {
at(0, 0, 0.6, 8.6, 8.6, 1.2, W);
at(0, 0, 1.3, 2.4, 2.4, 0.5, k === 'data' ? '#2563eb' : '#16a34a');
} else if (k === 'junction') {
at(0, 0, 2, 8, 8, 4, '#d1d5db');
}
}

placeSun(bb, half) {
this.sun.target.position.set(bb.cx * M, 0, bb.cy * M); this.scene.add(this.sun.target);
if (this.lighting === 'sonne') {
const dist = half * 2 + 25; const d = this.sunState().dir;
this.sun.position.set(bb.cx * M + d.x * dist, d.y * dist, bb.cy * M + d.z * dist);
this.sun.visible = this.sunState().elevation > 0;
this.sun.shadow.camera.far = dist + half * 2 + 10;
} else {
this.sun.position.set(bb.cx * M + 6, 12, bb.cy * M + 8); this.sun.visible = true; this.sun.shadow.camera.far = 60;
}
this.sun.shadow.camera.updateProjectionMatrix();
}

buildRoof(p, derived, degree) {
const show = !!this.opts.roof;
if (!show && this.lighting !== 'sonne') return;
this.roofMats = this.roofMats || {
roof: new THREE.MeshStandardMaterial({ color: '#9a4f3b', roughness: 0.85, side: THREE.DoubleSide }),
wall: new THREE.MeshStandardMaterial({ color: '#ebe8e1', roughness: 1, side: THREE.DoubleSide }),
shadow: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
};
const mesh = (positions, mat) => {
const g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.computeVertexNormals();
const m = new THREE.Mesh(g, show ? mat : this.roofMats.shadow); m.castShadow = true; m.receiveShadow = show; m.userData.roof = mat === this.roofMats.roof; if (!show) m.renderOrder = -1;
this.group.add(m);
};
if (derived.roof) {   // Decken folgen dem Dach: es liegt genau auf den Schrägen
buildHouseRoof(p, derived, { sun: show ? null : this.sunState(p).dir, degree, frame: (w, deg) => this.wallFrame(p, w, deg) }, (key, pos) => { if (pos.length) mesh(pos, this.roofMats[key]); });
return;
}
const roof = normRoof(p.roof);
const fr = roofFrame(p, roof);
if (!fr) return;
const H = roofBase(p, derived);
const c = Math.cos(fr.theta * Math.PI / 180); const s = Math.sin(fr.theta * Math.PI / 180);
const toUV = (x, y) => ({ u: (x - fr.cx) * c + (y - fr.cy) * s, v: -(x - fr.cx) * s + (y - fr.cy) * c });
const world = (u, v, h) => { const q = roofToPlan(fr, u, v); return [q.x * M, (H + h) * M, q.y * M]; };
const faces = roofFaces(fr, roof);
const holes = roofHoles(p, derived, toUV, show ? null : this.sunState(p).dir);
for (const f of faces.top) {
const plane = facePlane(f);
const contour = f.map((q) => new THREE.Vector2(q.u, q.v));
const poly = f.map((q) => ({ x: q.u, y: q.v }));
const cut = holes.map((h) => h((u, v) => H + plane(u, v)));
const inside = (h) => h.every((q) => pointInPoly({ x: q.u, y: q.v }, poly));
const myHoles = cut.filter(inside); const split = cut.filter((h) => !inside(h));   // über First oder Grat: aus den Dreiecken schneiden
const hv = myHoles.map((h) => h.map((q) => new THREE.Vector2(q.u, q.v)));
const all = contour.concat(...hv);
const pos = [];
for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, hv)) {
let pieces = [[all[i], all[j], all[k]].map((q) => ({ x: q.x, y: q.y }))];
for (const h of split) pieces = pieces.flatMap((q) => subtractRect(q, quadRect(h)));
for (const pc of pieces) for (let a = 1; a < pc.length - 1; a++) {
const tri = [pc[0], pc[a], pc[a + 1]].map((q) => world(q.x, q.y, plane(q.x, q.y)));
const nrm = new THREE.Vector3().subVectors(new THREE.Vector3(...tri[1]), new THREE.Vector3(...tri[0])).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...tri[2]), new THREE.Vector3(...tri[0])));
if (nrm.y < 0) tri.reverse();
pos.push(...tri.flat());
}
}
mesh(pos, this.roofMats.roof);
}
for (const g of faces.gables) {
const pos = [];
const pts = g.map((q) => world(q.u, q.v, q.h));
for (let i = 1; i < pts.length - 1; i++) pos.push(...pts[0], ...pts[i], ...pts[i + 1]);
mesh(pos, faces.flat ? this.roofMats.roof : this.roofMats.wall);
}
}

buildHeat(p, derived) {
if (this.legend) this.legend.style.display = this.opts.heat ? 'block' : 'none';
if (!this.opts.heat) return;
const st = this.sunState(p); const sun = { elevation: st.elevation, dir: st.dir };
if (!this.legend) {
this.legend = document.createElement('div');
this.legend.style.cssText = 'position:absolute;left:10px;bottom:10px;background:rgba(255,255,255,.92);border-radius:8px;padding:6px 10px;font:12px system-ui;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,.25)';
const stops = [5, 50, 100, 200, 500, 1000, 2000];
this.legend.innerHTML = '<div style="margin-bottom:3px"><b>Helligkeit</b> auf Tischhöhe (Lux)</div><div style="display:flex">' + stops.map((v) => `<span style="background:rgb(${luxColor(v).join(',')});color:${v >= 200 ? '#111' : '#fff'};padding:2px 6px;min-width:34px;text-align:center">${v}</span>`).join('') + '</div>';
this.container.style.position = this.container.style.position || 'relative';
this.container.appendChild(this.legend);
}
for (const d of Object.values(derived.rooms)) {
const over = partsOf(p, derived, d.room.id).filter((q) => floorZ(q.room) === floorZ(d.room)).map((q) => q.room.id); if (over[0] !== d.room.id) continue;   // Teile eines Raums auf gleicher Höhe: eine Karte ohne Naht
const m = luxMap(p, derived, d.room.id, sun, { step: 25, heightAt: (it) => itemBase(p, derived, it), over });
if (!m) continue;
const cv = document.createElement('canvas'); cv.width = m.nx; cv.height = m.ny;
const ctx = cv.getContext('2d'); const img = ctx.createImageData(m.nx, m.ny);
for (let i = 0; i < m.vals.length; i++) {
const v = m.vals[i]; if (Number.isNaN(v)) continue;
const [r, g, b] = luxColor(v); img.data.set([r, g, b, 215], i * 4);
}
ctx.putImageData(img, 0, 0);
const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
const plane = new THREE.Mesh(new THREE.PlaneGeometry(m.nx * m.step * M, m.ny * m.step * M), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
plane.rotation.x = -Math.PI / 2;
plane.position.set((m.x0 + (m.nx * m.step) / 2) * M, (floorZ(d.room) + 1.2) * M, (m.y0 + (m.ny * m.step) / 2) * M);
plane.renderOrder = 3;
this.group.add(plane);
}
}

buildWalkItem(batch, it, base) {
const r = (it.rot * Math.PI) / 180;
const ax = { x: Math.cos(r), y: 0, z: Math.sin(r) };
const ay = { x: 0, y: 1, z: 0 };
const az = { x: -Math.sin(r), y: 0, z: Math.cos(r) };
const key = surfaceKey(it.floor?.mat || 'default', it.floor?.layout, it.floor?.turn);
const top0 = base + (it.y0 || 0);
if (it.walk === 'platform') {
batch.box(key, { x: it.x * M, y: (top0 + it.h / 2) * M, z: it.y * M }, ax, ay, az, it.w * M, it.h * M, it.d * M);
return;
}
buildStair(batch, it, base, key);
}

buildRoom(batch, p, d, V, p0 = this.lastP) {
const r = d.room;
const pts = d.inner;
const contour = pts.map((q) => new THREE.Vector2(q.x, q.y));
const tris = THREE.ShapeUtils.triangulateShape(contour, []);
const key = surfaceKey(r.floor?.mat || 'default', r.floor?.layout, r.floor?.turn);
for (const [i, j, k] of tris) {
const q = [pts[i], pts[j], pts[k]];
batch.poly(key, q.map((c) => V(c.x, floorZ(r) + 0.2, c.y, c.x * M, c.y * M)), [0, 1, 0]);
}
const shadowOnly = !this.opts.ceiling;
if (shadowOnly && this.lighting !== 'sonne') return;   // in der Sonnensimulation wirft die Decke Schatten, auch wenn sie ausgeblendet ist
const ca = d.ceilingAt;
const cmat = shadowOnly ? 'shadowonly' : (r.ceilingMat || 'putz-weiss');
const skies = Object.values(p.skylights || {}).map((sk) => [sk, this.lastD.rooms[skyRoom(this.lastD, sk)]]).filter(([sk, s]) => s && polyOverlap(d.center, skyCorners(sk, skyPose(s, sk))) > 1);   // auch Fenster, die über eine Wand hierher reichen; Lage aus ihrem Raum
const holes = skies.map(([sk, s]) => skyHole(sk, s)); const above = skies.map(([sk, s]) => skyHoleAbove(sk, s, SHADE)); const minus = (ps, hs) => hs.reduce((a, h) => a.flatMap((q) => subtractRect(q, h)), ps);
const gap = !shadowOnly && gapOf(p, d); const open = gap ? [...holes, gapHole(gap)] : holes;   // Spalt zur Wand: nur die sichtbare Decke endet davor
for (const t of THREE.ShapeUtils.triangulateShape(d.center.map((q) => new THREE.Vector2(q.x, q.y)), [])) {
const pieces = ca.split(t.map((i) => ({ x: d.center[i].x, y: d.center[i].y })));   // je Ebene der Decke ein Stück, ohne die Öffnungen der Dachfenster
for (const part of minus(pieces, open)) batch.poly(cmat, part.map((c) => V(c.x, ca.fn(c.x, c.y) - 0.3, c.y, c.x * M, c.y * M)), [0, -1, 0]);
for (const part of minus(pieces, above)) batch.poly('shadowonly', part.map((c) => V(c.x, ca.fn(c.x, c.y) + SHADE, c.y)), [0, -1, 0]);
}
}
}

function flaecheZu(key) {
const [art, a, b] = key.split(':');
return art === 'tuer' ? tuerFlaeche(a, b) : art === 'sockel' ? sockelFlaeche(a) : art === 'front' || art === 'body' ? frontFlaeche(a) : key === 'frame' ? fensterFlaeche : key === 'wood' ? altTuerFlaeche : null;
}
