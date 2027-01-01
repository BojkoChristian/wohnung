import * as THREE from 'three';
import { formOf, leuchteOf } from './furniture-leuchten.js';
import { bodyColor, MAX_NEIG } from './lighting.js';
import { frontDef, drawWood, TEXTURE_CM } from './cabinet.js';

const SEG = 40;
const SPOT_SICHT = (10 * Math.PI) / 180;   // so weit kippt der Einsatz eines Einbauspots sichtbar aus der Decke
const rad = (d) => (d * Math.PI) / 180;
const BLACK = '#2b2b28'; const WHITE = '#f4f3ef'; const BRASS = '#b28f55'; const MARBLE = '#e9e6df';

let oak = null;
function oakMaterial() {
if (!oak) { const t = new THREE.CanvasTexture(drawWood(frontDef('eiche'))); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / TEXTURE_CM, 1 / TEXTURE_CM); oak = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); }
return oak;
}

const cache = new Map();

const GLAS_FARBE = /* glsl */`
{
vec3 gv = normalize( vViewPosition ); float ndv = abs( dot( normalize( normal ), gv ) ); float f = 1.0 - ndv;
vec3 r = ( vec4( reflect( - gv, normalize( normal ) ), 0.0 ) * viewMatrix ).xyz;
float vorn = gl_FrontFacing ? 1.0 : 0.4;
float glanz = 0.85 * pow( max( dot( r, normalize( vec3( - 0.55, 0.7, 0.45 ) ) ), 0.0 ), 90.0 ) + 0.55 * pow( max( dot( r, normalize( vec3( 0.75, 0.35, - 0.55 ) ) ), 0.0 ), 220.0 )
+ 0.5 * pow( max( dot( r, normalize( vec3( 0.5, 0.25, 0.83 ) ) ), 0.0 ), 260.0 );
float az = atan( r.z, r.x );
float fenster = smoothstep( 0.22, 0.05, abs( az - 2.5 ) ) * smoothstep( - 0.2, 0.05, r.y ) * smoothstep( 0.7, 0.45, r.y ) * smoothstep( 0.015, 0.04, abs( az - 2.5 ) );
#if defined( HOF )
float a = 0.0; vec3 c = vec3( 1.0, 0.52, 0.17 ) * ( 0.14 * pow( ndv, 4.0 ) + 0.04 * ndv * ndv );
#elif defined( BIRNE )
float kern = pow( ndv, 1.6 );
vec3 warm = mix( vec3( 0.86, 0.42, 0.08 ), vec3( 1.0, 0.62, 0.2 ), kern );
float a = mix( 0.16 + 0.3 * pow( f, 4.0 ), 0.2 + 0.08 * kern + 0.25 * pow( f, 3.0 ), an );
vec3 c = mix( vec3( 0.62, 0.45, 0.22 ), warm, an ) * a + an * warm * ( 0.03 + 0.05 * kern ) + vec3( 1.0, 0.97, 0.92 ) * ( glanz * 0.6 + 0.1 * pow( f, 3.0 ) ) * vorn;
#else
float a = 0.018 + 0.09 * f * f + 0.55 * pow( f, 4.0 );
vec3 c = vec3( 0.46, 0.36, 0.24 ) * a + vec3( 1.0, 0.97, 0.92 ) * ( glanz + 0.16 * fenster + 0.14 * pow( f, 4.0 ) ) * vorn
+ an * vec3( 1.0, 0.68, 0.3 ) * ( 0.01 + 0.09 * pow( f, 3.0 ) );
#endif
gl_FragColor = vec4( c, a );
}
`;
function glas(on, art = 'KUGEL') {
const key = `glas${on}${art}`; const birne = art === 'BIRNE';
if (!cache.has(key)) {
const m = new THREE.MeshStandardMaterial({ color: birne ? '#e8b463' : '#efe7d8', roughness: 0.05, opacity: birne ? 0.4 : 0.14, transparent: true, depthWrite: false, side: THREE.DoubleSide });
m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
m.userData.noLamps = true;
m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n#define ${art}\nconst float an = ${on ? '1.0' : '0.0'};\n${GLAS_FARBE}`); };
m.customProgramCacheKey = () => key;
cache.set(key, m);
}
return cache.get(key);
}

function kit(g, { on, kelvin, farbe, holz }) {
const mat = (roh, o = {}) => { const color = farbe ? farbe(roh) : roh; const k = color + JSON.stringify(o); if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide, ...o })); return cache.get(k); };
const tone = new THREE.Color(); const { r: cr, g: cg, b: cb } = tone.clone().set(bodyColor(kelvin)).getRGB({}, THREE.SRGBColorSpace);
const shine = (geo, k) => {
geo.computeBoundingBox(); const b = geo.boundingBox; const P = geo.attributes.position; const h = b.max.y - b.min.y; const R = Math.max(b.max.x, 0.01); const flat = h < R * 0.6; const col = [];
for (let i = 0; i < P.count; i++) {
const t = geo.type === 'ExtrudeGeometry' ? 0.5 : flat ? 1 - (Math.hypot(P.getX(i), P.getZ(i)) / R) ** 2 : 1 - Math.abs((2 * (P.getY(i) - b.min.y)) / h - 1) ** 1.7; const w = Math.min(1, Math.max(0, t)) * 0.75;
tone.setRGB((cr + (1 - cr) * w) * k, (cg + (0.985 - cg) * w) * k, (cb + (0.95 - cb) * w) * k, THREE.SRGBColorSpace); col.push(tone.r, tone.g, tone.b);
}
geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
};
const add = (geo, m, x = 0, y = 0, z = 0) => { if (m.userData.shine) shine(geo, m.userData.shine); const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); g.add(q); return q; };
const k = {
mat, add, an: on, put: (o) => g.add(o), holz: () => (holz ? holz(oakMaterial()) : oakMaterial()),
glas: (art) => glas(on, art),
faden() {
if (!on) return mat('#a8843f', { roughness: 0.4, metalness: 0.4 });
if (!cache.has('faden')) cache.set('faden', new THREE.MeshBasicMaterial({ color: '#fff1c2', toneMapped: false }));
return cache.get('faden');
},
metal: (color = BLACK) => mat(color, { roughness: 0.48, metalness: 0.15 }),
brass: () => mat(BRASS, { roughness: 0.3, metalness: 0.45 }),
glow(color = '#f7f3ea', strength = 1) {
if (!on) return mat(color, { roughness: 0.6 });
const key = `glow${strength}`; if (!cache.has(key)) { const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }); m.userData.shine = strength; cache.set(key, m); }
return cache.get(key);
},
lathe: (pts, m, x = 0, y = 0, z = 0) => add(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.001), h)), SEG), m, x, y, z),
disc: (r, h, m, x = 0, y = 0, z = 0) => { const f = Math.min(0.4, h / 3, r / 3); return k.lathe([[0, 0], [r - f, 0], [r, f], [r, h - f], [r - f, h], [0, h]], m, x, y, z); },
ball: (r, m, x, y, z = 0) => add(new THREE.SphereGeometry(r, SEG, 26), m, x, y, z),
rod: (a, b, r, m, r2 = r) => { const A = new THREE.Vector3(...a); const B = new THREE.Vector3(...b); const v = B.clone().sub(A); const q = add(new THREE.CylinderGeometry(r2, r, v.length(), 16), m); q.position.copy(A.add(B).multiplyScalar(0.5)); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); return q; },
slab: (w, d, h, r, m, x = 0, y = 0, z = 0) => {
const s = new THREE.Shape(); const a = w / 2; const b = d / 2; const c = Math.min(r, a, b);
s.moveTo(-a + c, -b); s.lineTo(a - c, -b); s.absarc(a - c, -b + c, c, -Math.PI / 2, 0); s.lineTo(a, b - c); s.absarc(a - c, b - c, c, 0, Math.PI / 2); s.lineTo(-a + c, b); s.absarc(-a + c, b - c, c, Math.PI / 2, Math.PI); s.lineTo(-a, -b + c); s.absarc(-a + c, -b + c, c, Math.PI, Math.PI * 1.5);
const f = Math.min(0.25, h / 4); const geo = new THREE.ExtrudeGeometry(s, { depth: h - 2 * f, bevelEnabled: true, bevelSize: f, bevelThickness: f, bevelOffset: -f, bevelSegments: 2, curveSegments: 10 });
geo.rotateX(-Math.PI / 2); geo.translate(0, f, 0); return add(geo, m, x, y, z);
},
tube: (pts, r, m) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 60, r, 12), m),
shade: (r1, r2, y, h, color) => { k.lathe(Array.from({ length: 9 }, (_, i) => [r1 + ((r2 - r1) * i) / 8, (h * i) / 8]), k.glow(color, 0.94), 0, y); const e = k.mat(color); k.lathe([[r1 + 0.15, 0], [r1 + 0.15, 0.8]], e, 0, y); k.lathe([[r2 + 0.15, h - 0.8], [r2 + 0.15, h]], e, 0, y); },
};
return k;
}

function hang(k, it, y, tilt, m, x = 0, z = 0) {
k.rod([x, y, z], [x, it.h - 0.5, z], 0.28, m);
const c = k.disc(5.5, 2.2, m, 0, -2.2); const top = new THREE.Group(); top.add(c); top.position.y = it.h; top.quaternion.copy(tilt); return top;
}

const FORMS = {
l_pendel_kugel(k, it, { tilt }) {
const r = it.w / 2; const m = k.metal();
k.ball(r, k.glow('#faf6ec'), 0, r).scale.z = it.d / it.w; k.disc(3.2, 4, k.brass(), 0, 2 * r - 1); return hang(k, it, 2 * r + 2.5, tilt, m);
},
l_pendel_glas(k, it, { tilt }) {
const R = it.w / 2; const loch = Math.min(4.8, R * 0.35); const rand = Math.acos(loch / R); const o = R + R * Math.sin(rand);   // o: Höhe der Öffnung oben
const bogen = (r, m, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + ((a1 + Math.PI / 2) * i) / n; return [r * Math.cos(a), m + r * Math.sin(a)]; });
const metall = k.mat(it.color, { roughness: 0.28, metalness: 0.55 }); const schwarz = k.mat(BLACK, { roughness: 0.6 });
k.disc(2.3, 5.4, metall, 0, o - 5.6); k.disc(2.45, 0.7, schwarz, 0, o - 5.8); k.disc(1.6, 2, k.mat('#c9c6bd', { roughness: 0.35, metalness: 0.5 }), 0, o - 7.6);
const rb = Math.min(6.25, R * 0.4); const m = o - 9.2 - rb;
k.lathe([...bogen(rb, m, rad(52), 30), [rb * 0.4, m + rb * 0.96], [1.55, o - 7.4]], k.glas('BIRNE'));
k.rod([0, o - 7.5, 0], [0, m + 2.6, 0], 0.45, k.glas('BIRNE'));
for (let i = 0; i < 6; i++) {
const a = (i / 6) * Math.PI * 2; const P = (r, y) => [Math.cos(a) * r, m + y, Math.sin(a) * r];
k.tube([P(0.5, 3.1), P(1.8, 1.8), P(2.6, -0.8), P(2.2, -3)], 0.24, k.faden());
}
k.lathe(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [2.2 + 0.16 * Math.cos(a), 0.16 * Math.sin(a)]; }), k.faden(), 0, m - 3);
if (k.an) k.ball(rb * 1.9, k.glas('HOF'), 0, m).renderOrder = 0.4;
const kugel = k.lathe([...bogen(R, R, rand, 44), [loch, o + 0.8]], k.glas()); kugel.scale.z = it.d / it.w; kugel.renderOrder = 0.5;   // nach Lampe und Scheiben dahinter
k.disc(loch + 1.1, 1.9, metall, 0, o - 0.3); k.disc(2.9, 4.2, metall, 0, o + 1.5); k.disc(3.05, 0.5, schwarz, 0, o + 4.4); k.disc(1.1, 1.8, metall, 0, o + 5.6);
k.rod([0, o + 7, 0], [0, it.h - 1.5, 0], 0.32, schwarz);
const top = new THREE.Group(); top.add(k.disc(6, 1.8, schwarz, 0, -1.8), k.disc(1.1, 1.2, metall, 0, -2.8)); top.position.y = it.h; top.quaternion.copy(tilt); return top;
},
l_pendel_kuppel(k, it, { tilt }) {
const r = it.w / 2; const H = Math.min(22, r); const dome = (R, h, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * rad(84); return [R * Math.cos(a), h * Math.sin(a)]; });
const inner = dome(r - 0.7, H - 0.8).map(([a, b]) => [a, b + 0.6]);   // innen weiß, der Rand gehört zur Außenseite: keine Flächen übereinander
k.lathe([[r - 0.7, 0.6], [r - 0.6, 0.1], [r - 0.3, 0], [r - 0.05, 0.15], ...dome(r, H).slice(1)], k.mat(it.color, { roughness: 0.55 })); k.lathe(inner, k.mat('#fbfaf5')); k.ball(5, k.glow(), 0, Math.min(9, H * 0.45));
k.disc(3, 5, k.brass(), 0, H - 0.8); return hang(k, it, H + 4, tilt, k.metal());
},
l_pendel_esstisch(k, it, { tilt }) {
const m = k.metal(); k.slab(it.w, it.d, 4.4, it.d / 2, k.holz(), 0, 0.6);
k.slab(it.w - 3, it.d - 2.4, 0.9, it.d, k.glow('#fbf6ea'), 0, 0);
const top = new THREE.Group(); top.add(k.slab(36, 5.5, 2.2, 2.7, m, 0, -2.2)); top.position.y = it.h; top.quaternion.copy(tilt);
for (const s of [-1, 1]) { const e = new THREE.Vector3(s * 14, -1.2, 0).applyQuaternion(tilt); k.rod([s * it.w * 0.34, 5, 0], [e.x, it.h + e.y, e.z], 0.12, m); k.disc(0.9, 1, m, s * it.w * 0.34, 4.8); }
return top;
},
l_pendel_gruppe(k, it, { tilt }) {
const m = k.metal(it.color); const R = it.w / 2 - 8.5; const top = new THREE.Group(); top.add(k.disc(R + 3, 2.4, m, 0, -2.4)); top.position.y = it.h; top.quaternion.copy(tilt);
[[-90, 0], [30, 17], [150, 33]].forEach(([a, y]) => {
const x = Math.cos(rad(a)) * R; const z = Math.sin(rad(a)) * R * (it.d / it.w); const g = new THREE.Vector3(x, -1, z).applyQuaternion(tilt);
k.lathe([[8, 0], [7.8, 3], [6.6, 7], [4, 10.5], [2, 12], [1.8, 15.5], [0, 15.5]], m, x, y, z); k.lathe([[7.8, 0.05], [7.5, 3], [6.3, 7], [3.6, 10.3]], k.brass(), x, y, z); k.ball(3.6, k.glow(), x, y + 4, z);
k.rod([x, y + 15, z], [g.x, it.h + g.y, g.z], 0.22, m);
});
return top;
},
deckenlampe(k, it) { const r = it.w / 2; const { h } = it; k.disc(r * 0.8, 1.6, k.mat(WHITE), 0, h - 1.6); k.lathe([[0, 0], [r * 0.45, h * 0.05], [r * 0.8, h * 0.22], [r * 0.97, h * 0.5], [r, h * 0.68], [r * 0.93, h * 0.84], [r * 0.8, h - 1]], k.glow(it.color)); },
l_decke_rund(k, it) { const r = it.w / 2; const { h } = it; k.lathe([[r - 1, 1], [r - 1, 0.3], [r - 0.6, 0], [r - 0.2, 0.2], [r, 0.6], [r, h], [0, h]], k.metal(it.color)); k.lathe([[0, 0.3], [r * 0.7, 0.45], [r - 1, 0.9]], k.glow()); },
l_decke_eckig(k, it) { k.slab(it.w, it.d, it.h - 0.8, 2, k.mat(it.color), 0, 0.8); k.slab(it.w - 2, it.d - 2, 1.4, 1.5, k.glow(), 0, 0); },
l_einbauspot(k, it) { const r = it.w / 2; const { h } = it; k.lathe([[r * 0.7, h], [r * 0.72, h * 0.4], [r * 0.78, 0], [r * 0.94, 0.05], [r, h * 0.5], [r, h]], k.mat(it.color)); k.lathe([[0, h * 0.45], [r * 0.72, h * 0.45]], k.glow('#fffaf0')); },
l_einbauspot_schwenk(k, it, { tilt }) {
const r = it.w / 2; const { h } = it; const n = rad(Math.min(MAX_NEIG, it.neig || 0)); const down = new THREE.Vector3(0, -1, 0);
k.lathe([[r * 0.74, h], [r * 0.76, h * 0.5], [r * 0.82, 0], [r * 0.96, 0.05], [r, h * 0.5], [r, h]], k.mat(it.color));
k.lathe([[r * 0.5, h - 0.05], [r * 0.75, h - 0.05]], k.mat('#d6d4ce'));   // Schattenfuge um den Einsatz
const beam = new THREE.Vector3(0, -Math.cos(n), Math.sin(n)).applyQuaternion(tilt.clone().invert()); const angle = down.angleTo(beam);
const g = new THREE.Group(); g.name = 'einsatz'; g.position.y = h * 0.5; g.quaternion.setFromUnitVectors(down, beam);
if (angle > SPOT_SICHT) g.quaternion.slerp(new THREE.Quaternion(), 1 - SPOT_SICHT / angle);
g.add(k.lathe([[r * 0.64, 0.4], [r * 0.64, 0], [r * 0.56, -0.3], [r * 0.46, -0.3], [r * 0.42, -0.05]], k.mat(it.color, { roughness: 0.4 })), k.lathe([[0, -0.05], [r * 0.42, -0.05]], k.glow('#fffaf0'))); k.put(g);
},
l_pendel_opal(k, it, { tilt }) {
const r = it.w / 2; const steel = k.mat('#c6c4be', { roughness: 0.3, metalness: 0.45 });
k.ball(r, k.glow('#faf6ec'), 0, r);
k.disc(r * 0.46, 0.7, steel, 0, 2 * r - 0.75); k.disc(r * 0.4, 3.6, k.holz(), 0, 2 * r - 0.1); k.disc(r * 0.42, 0.9, steel, 0, 2 * r + 3.4); k.disc(r * 0.1, 1, steel, 0, 2 * r + 4.2);
return hang(k, it, 2 * r + 5, tilt, steel);
},
l_aufbauspot(k, it) { const r = it.w / 2; const { h } = it; k.lathe([[r - 0.5, 1.6], [r - 0.35, 0.1], [r, 0], [r, h - 0.3], [r - 0.3, h], [0, h]], k.metal(it.color)); k.lathe([[0, 1.6], [r - 0.45, 1.6]], k.glow('#fffaf0')); },
l_schiene(k, it) {
const m = k.metal(it.color); const { h } = it; k.slab(it.w, 3.4, 2.8, 0.4, m, 0, h - 2.8);
[-1, 0, 1].forEach((s) => {
const x = (s * it.w) / 3; k.slab(9, 3, 1.6, 0.8, m, x, h - 4.2); k.rod([x, h - 4, 0], [x, h - 7, 0], 0.7, m);
const a = rad(s === 0 ? -16 : 16); const g = new THREE.Group(); const L = 11; g.add(k.lathe([[2.8, 0.9], [2.95, 0.05], [3.3, 0], [3.3, L - 0.6], [2.7, L], [0, L]], m, 0, -L + 3), k.lathe([[0, 0.9], [2.85, 0.9]], k.glow('#fffaf0'), 0, -L + 3)); g.position.set(x, h - 8.4, 0); g.rotation.x = a; k.put(g);
});
},
stehlampe(k, it) { const r = it.w / 2; const { h } = it; const H = Math.min(28, h * 0.3); const m = k.metal(); k.disc(r * 0.85, 1.8, m); k.rod([0, 1.5, 0], [0, h - H * 0.5, 0], 0.9, m); k.shade(r, r * 0.86, h - H, H, it.color); k.ball(3.2, k.glow(), 0, h - H * 0.5); },
l_steh_schirm(k, it) {
const { w, h } = it; const H = Math.min(32, h * 0.3); const y = h * 0.66; const o = k.holz(); k.disc(4, 3, k.metal(), 0, y - 1); k.rod([0, y, 0], [0, h - H * 0.5, 0], 0.8, k.metal());
for (const a of [90, 210, 330]) k.rod([Math.cos(rad(a)) * w * 0.47, 0, Math.sin(rad(a)) * w * 0.47], [Math.cos(rad(a)) * 2.2, y, Math.sin(rad(a)) * 2.2], 0.9, o, 1.5);
k.shade(w * 0.47, w * 0.38, h - H, H, it.color); k.ball(3.4, k.glow(), 0, h - H * 0.5);
},
l_bogen(k, it) {
const { w, h } = it; const m = k.metal(it.color); const x0 = -w / 2 + 14; const x1 = w * 0.36; const s = h * 0.45; const ry = h - 1 - s; const yh = h * 0.72; const end = Math.asin(Math.min(0.95, (yh + 17 - s) / ry)); const rx = (x1 - x0) / (1 + Math.cos(end)); const cx = x0 + rx;
k.disc(13.5, 6, k.mat(MARBLE, { roughness: 0.3 }), x0, 0); const pts = [[x0, 5, 0], [x0, s * 0.35, 0], [x0, s * 0.7, 0]]; for (let i = 0; i <= 12; i++) { const a = Math.PI + ((end - Math.PI) * i) / 12; pts.push([cx + rx * Math.cos(a), s + ry * Math.sin(a), 0]); }
k.tube(pts, 1, m);
const dome = (r, H) => Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * rad(85); return [r * Math.cos(a), H * Math.sin(a)]; });
k.lathe(dome(16, 14), m, x1, yh); k.lathe(dome(15.6, 13.5), k.brass(), x1, yh); k.disc(2.2, 4.5, m, x1, yh + 13); k.ball(4.2, k.glow(), x1, yh + 5);
},
l_lese(k, it) {
const { w, h } = it; const m = k.metal(it.color); const x0 = -w / 2 + 11; const x1 = w * 0.34; k.disc(11, 1.6, m, x0, 0); k.rod([x0, 1.5, 0], [x0, h - 4, 0], 0.7, m); k.ball(1.4, k.brass(), x0, h - 4);
k.rod([x0, h - 4, 0], [x1 - 1, h - 9, 0], 0.55, m); const g = new THREE.Group(); g.add(k.lathe([[5.6, 0], [5.4, 3], [2.6, 9], [2, 12], [0, 12]], m, 0, -9), k.lathe([[5.4, 0.05], [5.2, 3], [2.4, 8.6]], k.mat('#fbfaf5'), 0, -9), k.ball(2.3, k.glow(), 0, -5.5)); g.position.set(x1 - 0.5, h - 10, 0); g.rotation.z = rad(14); k.put(g);
},
l_tisch(k, it) {
const { w, h } = it; const r = w / 2; const H = h * 0.44; const y = h - H; const b = y * 0.86;
k.lathe([[0, 0], [4.6, 0], [5.2, 0.6], [7.6, b * 0.25], [8.4, b * 0.45], [7.2, b * 0.68], [3.6, b * 0.88], [2.2, b], [0, b]].map(([a, c]) => [(a * w) / 30, c]), k.mat(it.color, { roughness: 0.32 }));
k.rod([0, b - 0.5, 0], [0, y + H * 0.5, 0], 0.7, k.brass()); k.shade(r, r * 0.74, y, H, '#f3ead8'); k.ball(3, k.glow(), 0, y + H * 0.45);
},
l_nacht(k, it) { const { w, h } = it; const r = w / 2; const b = Math.max(3, h - w * 0.95); k.disc(w * 0.34, b, k.holz()); k.lathe([[w * 0.2, 0], [w * 0.2, 1.4]], k.brass(), 0, b - 0.3); k.ball(r, k.glow('#faf4e6'), 0, h - r); },
wandlampe(k, it) { const { w, d, h } = it; k.slab(w * 0.55, 1.4, h * 0.7, 0.5, k.metal(), 0, h * 0.15, -d / 2 + 0.7); k.rod([0, h * 0.5, -d / 2 + 1], [0, h * 0.5, 0], 0.8, k.brass()); const b = k.ball(1, k.glow(it.color), 0, h * 0.5, d * 0.08); b.scale.set(w / 2, h / 2, d * 0.42); },
l_wand_auf_ab(k, it) {
const { w, d, h } = it; const r = w / 2; const z = d / 2 - r; const m = k.metal(it.color); k.slab(w * 0.7, 1.2, h * 0.5, 0.4, m, 0, h * 0.25, -d / 2 + 0.6); k.rod([0, h / 2, -d / 2 + 1], [0, h / 2, z], 1.3, m);
k.lathe([[r - 0.4, 1.4], [r - 0.35, 0], [r, 0], [r, h], [r - 0.35, h], [r - 0.4, h - 1.4]], m, 0, 0, z); for (const y of [1.4, h - 1.4]) k.lathe([[0, y], [r - 0.4, y]], k.glow('#fffaf0'), 0, 0, z);
},
l_spiegel(k, it) { const { w, d, h } = it; const m = k.metal(it.color); k.slab(12, 1.4, h, 0.6, m, 0, 0, -d / 2 + 0.7); k.rod([0, h * 0.6, -d / 2 + 1], [0, h * 0.6, d / 2 - 1.6], 0.7, m); k.slab(w, 3, 1.4, 0.4, m, 0, h * 0.6 - 0.9, d / 2 - 1.6); k.slab(w - 0.8, 2.6, 2, 0.8, k.glow('#fbfaf4'), 0, h * 0.6 - 2.7, d / 2 - 1.6); },
l_leiste(k, it) { const { w, d, h } = it; k.slab(w, d, h * 0.6, 0.15, k.mat(it.color, { metalness: 0.25, roughness: 0.4 }), 0, h * 0.4); k.slab(w - 0.6, d - 0.3, h * 0.6, 0.3, k.glow('#fdfbf5'), 0, 0); },
};

export function buildLeuchte(it, { on = false, kelvin = 2700, slope = null, farbe = null, holz = null } = {}) {
const key = formOf(it); const form = FORMS[key]; if (!form) return null;
const g = new THREE.Group(); const r = rad(it.rot || 0); const a = slope ? slope.a * Math.cos(r) + slope.b * Math.sin(r) : 0; const b = slope ? -slope.a * Math.sin(r) + slope.b * Math.cos(r) : 0;
const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-a, 1, -b).normalize());
const top = form(kit(g, { on, kelvin, farbe, holz }), it, { tilt });
if (top) g.add(top);
let out = g;
if (!top && leuchteOf(it)?.ort === 'decke' && (a || b)) { g.position.y = -it.h; const pivot = new THREE.Group(); pivot.add(g); pivot.position.y = it.h; pivot.quaternion.copy(tilt); out = new THREE.Group(); out.add(pivot); }
out.name = it.name || 'Leuchte'; out.userData.leuchte = true;
return out;
}
export function freeLeuchte(g) { g.traverse((o) => { o.geometry?.dispose(); }); }
