import * as THREE from 'three';
import { candela, coneCandela, coneOf, pickShadowCasters, MAX_SHADOW_LIGHTS } from './lighting.js';
import { allLamps, blockers, wallRow, reach, roomGlow, trichterGlow, eyeGain, lampColor, MAX_LAMPS, ROW, SOFT_EDGE, SOFT_WALL, SAME_WALL, EDGE_STEP, LIFT, LIFT_FAR } from './lampfield.js';
import { bounds } from './geom2d.js';
import { itemPolys } from './collision.js';
import { ort } from './leibung.js';
import { trichterSchatten } from './leibung-schatten.js';
import { itemBase } from './levels.js';
import { floorZ, ceilingAt, roomAt } from './rooms.js';

const M = 0.01;
const PHYS_GAIN = 0.15;      // Abgleich der Lichtstärke (Candela) auf die Belichtung der Ansicht
const GLOW_MAX = 3;          // größter Wert im Streulichtbild
const TEXEL = 5;             // cm je Bildpunkt im Streulichtbild

const PARS = /* glsl */`
uniform highp sampler2D lampData;    // je Leuchte: Ort + Schattenplatz, Farbe + Art, Richtung + Kegelrand, halbe Linie + Kegelmitte, Reichweite im Plan
uniform highp sampler2D lampWalls;   // je Leuchte: Rundumblick auf die Wände
uniform sampler2D lampRooms;         // Streulicht über dem Grundriss
uniform int lampCount;
uniform vec4 lampBox;
uniform vec2 lampCap;                // ab hier wird die Summe aller Leuchten weich begrenzt, höchster Wert (0 = unbegrenzt)
uniform vec4 lampGain;               // direkt, Streulicht, Dämpfung heller Stellen, Kraft der Lichtfarbe
float lampPast( vec4 w, float inv, float slope ) { return inv >= w.y ? 1.0 : max( saturate( 1.0 + ( inv / w.y - 1.0 ) * ${(1 / SOFT_WALL).toFixed(1)} ), saturate( 1.0 + ( w.z - slope ) * ${(1 / SOFT_EDGE).toFixed(1)} ) * saturate( 1.0 + ( slope - w.w ) * ${(1 / SOFT_EDGE).toFixed(1)} ) ); }
float lampGap( ivec2 k, int row, float f, float inv, float slope, out bool past ) {
vec4 a = texelFetch( lampWalls, ivec2( k.x, row ), 0 ); vec4 b = texelFetch( lampWalls, ivec2( k.y, row ), 0 );
past = max( a.y, b.y ) <= inv; if ( past ) return 1.0;
if ( abs( a.y - b.y ) < ${SAME_WALL} * max( a.y, b.y ) ) return lampPast( mix( a, b, f ), inv, slope );
return mix( lampPast( a, inv, slope ), lampPast( b, inv, slope ), f );
}
float lampGaps( int i, float turn, float inv, float slope ) {
float at = turn * ${ROW}.0 - 0.5; float k = floor( at ); ivec2 q = ivec2( int( k ), int( k ) + 1 ) & ${ROW - 1};
bool past; float light = lampGap( q, i * 2, at - k, inv, slope, past ); if ( past || light <= 0.0 ) return light;   // noch vor dem ersten Durchlass: die weiteren liegen dahinter
return light * lampGap( q, i * 2 + 1, at - k, inv, slope, past );
}
float lampSight( int i, vec3 w, vec2 n ) {
const float s = ${(EDGE_STEP / ROW).toFixed(8)};
w.xz += n * ( ${LIFT} + ${LIFT_FAR} * length( w.xz ) );
float inv = 1.0 / max( length( w.xz ), 0.01 ); float turn = atan( w.z, w.x ) / PI2 + 0.5; float row = ( float( i * 2 ) + 0.5 ) / ${(MAX_LAMPS * 2).toFixed(1)};
vec2 a = textureLod( lampWalls, vec2( turn - s, row ), 0.0 ).xy; vec2 b = textureLod( lampWalls, vec2( turn + s, row ), 0.0 ).xy;
vec2 free = 0.5 * saturate( 1.0 + ( inv / max( vec2( a.x, b.x ), 1e-4 ) - 1.0 ) * ${(1 / SOFT_WALL).toFixed(1)} );   // dichte Wände
if ( max( a.y, b.y ) <= 0.0 || free.x + free.y <= 0.0 ) return free.x + free.y;
float slope = w.y * inv;   // Steigung von der Leuchte zum Punkt
return ( free.x > 0.0 ? free.x * lampGaps( i, turn - s, inv, slope ) : 0.0 ) + ( free.y > 0.0 ? free.y * lampGaps( i, turn + s, inv, slope ) : 0.0 );
}
float lampShadow( int slot ) {
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_POINT_LIGHT_SHADOWS > 0
if ( ! receiveShadow ) return 1.0;
#define LAMP_SHADOW( n ) if ( slot == n ) return getPointShadow( pointShadowMap[ n ], pointLightShadows[ n ].shadowMapSize, 1.0, pointLightShadows[ n ].shadowBias, pointLightShadows[ n ].shadowRadius, vPointShadowCoord[ n ], pointLightShadows[ n ].shadowCameraNear, pointLightShadows[ n ].shadowCameraFar );
${Array.from({ length: MAX_SHADOW_LIGHTS }, (_, i) => `#if NUM_POINT_LIGHT_SHADOWS > ${i}\n\t\tLAMP_SHADOW( ${i} )\n\t\t#endif`).join('\n\t\t')}
#endif
return 1.0;
}
`;
const MAIN = /* glsl */`
if ( lampCount > 0 ) {
vec3 lampP = cameraPosition + ( vec4( geometryPosition, 0.0 ) * viewMatrix ).xyz;
vec3 lampN = ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz;
vec2 lampFace = ( vec4( nonPerturbedNormal, 0.0 ) * viewMatrix ).xz;
#ifdef DOUBLE_SIDED
float lampBack = gl_FrontFacing || lampN.y < 0.5 ? 1.0 : 0.0;   // Decken von oben gesehen bleiben dunkel
#else
float lampBack = 1.0;
#endif
vec3 lampD = reflectedLight.directDiffuse;
vec3 lampS = reflectedLight.directSpecular;
float lampSum = 0.0;
for ( int i = 0; i < lampCount; i ++ ) {
vec4 e = texelFetch( lampData, ivec2( 4, i ), 0 );   // so weit reicht diese Leuchte höchstens
if ( lampP.x < e.x || lampP.z < e.y || lampP.x > e.z || lampP.z > e.w ) continue;
vec4 a = texelFetch( lampData, ivec2( 0, i ), 0 );
vec4 b = texelFetch( lampData, ivec2( 1, i ), 0 );
vec3 v = a.xyz - lampP;
float stretch = 0.0;
vec4 d = texelFetch( lampData, ivec2( 3, i ), 0 );
if ( b.w > 1.5 ) {   // Lichtlinie: der nächste Punkt darauf zählt
stretch = dot( d.xyz, d.xyz );
v += d.xyz * clamp( - dot( v, d.xyz ) / stretch, - 1.0, 1.0 );
}
float d2 = dot( v, v );
vec3 dir = v / sqrt( d2 + 1e-6 );
if ( d2 > 256.0 || dot( dir, lampN ) <= 0.0 ) continue;
float power = 1.0 / sqrt( ( d2 + 0.02 ) * ( d2 + 0.02 + stretch ) ) * pow2( saturate( 1.0 - pow2( d2 / 256.0 ) ) );
if ( b.w > 0.5 ) {
vec4 c = texelFetch( lampData, ivec2( 2, i ), 0 );
power *= smoothstep( c.w, d.w, - dot( dir, c.xyz ) );
if ( power <= 0.0 ) continue;
}
if ( power * max( b.r, b.b ) * lampGain.x < 0.006 ) continue;   // nicht mehr zu sehen
power *= lampSight( i, lampP - a.xyz, lampFace );
if ( power <= 0.0 ) continue;
if ( a.w >= 0.0 ) power *= lampShadow( int( a.w ) );
directLight.direction = normalize( ( viewMatrix * vec4( dir, 0.0 ) ).xyz );
float top = max( b.r, b.b ) * power * lampGain.x;
directLight.color = pow( b.rgb / max( b.r, b.b ), vec3( lampGain.w ) ) * max( b.r, b.b ) * power * lampGain.x / ( 1.0 + top * lampGain.z ) * lampBack;
directLight.visible = true;
lampSum += top / ( 1.0 + top * lampGain.z ) * lampBack * dot( dir, lampN );
RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
vec3 lampGlow = textureLod( lampRooms, ( lampP.xz + lampN.xz * 0.07 - lampBox.xy ) * lampBox.zw, 0.0 ).rgb;
lampGlow *= lampGlow * ${GLOW_MAX.toFixed(1)} * lampGain.y * lampBack;
lampSum += max( lampGlow.r, lampGlow.b );
if ( lampCap.y > 0.0 && lampSum > lampCap.x ) {   // hell, aber nie ausgebrannt: Farbe und Verhältnis bleiben
float room = lampCap.y - lampCap.x;
float k = ( lampCap.x + room * ( 1.0 - exp( ( lampCap.x - lampSum ) / room ) ) ) / lampSum;
reflectedLight.directDiffuse = lampD + ( reflectedLight.directDiffuse - lampD ) * k;
reflectedLight.directSpecular = lampS + ( reflectedLight.directSpecular - lampS ) * k;
lampGlow *= k;
}
irradiance += lampGlow;
}
`;

function lampify(mat, uniforms, licht) {
if (!mat?.isMeshStandardMaterial || mat.userData.noLamps || mat.userData.lamps === uniforms) return;
mat.userData.lamps = uniforms;
mat.onBeforeCompile = (shader) => {
mat.userData.patch?.(shader);   // realistische Möbel (werkstoffe.js)
Object.assign(shader.uniforms, uniforms);
shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${PARS}`).replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${MAIN}`);
licht.zusatz?.(shader);   // Echtes Licht (echtlicht.js)
};
const schluessel = mat.customProgramCacheKey; mat.customProgramCacheKey = function () { return schluessel.call(this) + (licht.zusatz ? '+echt' : ''); };
mat.needsUpdate = true;
}

const dataTexture = (data, w, h, type, filter) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, type); t.minFilter = t.magFilter = filter; t.generateMipmaps = false; t.needsUpdate = true; return t; };

export class LampLight {
constructor() {
this.group = new THREE.Group();          // Schattenlichter und Lichtscheine
this.lamps = [];                         // Lichtquellen, siehe allLamps
this.data = new Float32Array(MAX_LAMPS * 20); this.rows = new Uint16Array(MAX_LAMPS * ROW * 8); this.rowKeys = [];
this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 4;
this.uniforms = {
lampData: { value: dataTexture(this.data, 5, MAX_LAMPS, THREE.FloatType, THREE.NearestFilter) },
lampWalls: { value: dataTexture(this.rows, ROW, MAX_LAMPS * 2, THREE.HalfFloatType, THREE.LinearFilter) },
lampRooms: { value: this.roomTexture() },
lampCount: { value: 0 }, lampBox: { value: new THREE.Vector4(0, 0, 1, 1) }, lampGain: { value: new THREE.Vector4(1, 1, 0, 1) }, lampCap: { value: new THREE.Vector2(0, 0) },
};
this.uniforms.lampWalls.value.wrapS = THREE.RepeatWrapping;
this.casters = Array.from({ length: MAX_SHADOW_LIGHTS }, () => {
const l = new THREE.PointLight('#000000', 1, 0, 2); l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.02; l.shadow.radius = 2.5; l.shadow.camera.near = 0.15; l.shadow.camera.far = 14;
this.group.add(l); return l;
});
this.halo = halos(this.uniforms); this.group.add(this.halo);
this.zusatz = null;                      // weiterer Umbau der Materialien, solange das echte Licht an ist
this.shadows = true; this.eye = null;    // eye: Gewöhnung des Auges, siehe eyeGain
}
roomTexture() { const t = new THREE.CanvasTexture(this.canvas); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t; }
attach(root) { root.traverse((o) => { for (const m of [o.material].flat()) if (m) lampify(m, this.uniforms, this); }); }
update(p, derived) {
const lamps = this.lamps = allLamps(p, derived); const walls = blockers(p, derived);
const key = JSON.stringify([p.walls, p.nodes, p.openings, Object.values(derived.rooms).map((d) => [d.room.floor?.z, d.room.height, d.room.slope, d.room.open, d.room.ownCeiling, d.room.toPurlin, d.room.purlinUnder]), p.roof]); let rowsChanged = false;
const spots = [...pickShadowCasters(lamps.map((l) => l.lumen), MAX_SHADOW_LIGHTS, lamps.map((l) => l.rid))];
const gain = this.eye ? eyeGain(derived, lamps, this.eye) : lamps.map(() => 1);
lamps.forEach((l, i) => {
const cone = coneOf(l.strahl); const base = candela(l.lumen); const c = lampColor(l.kelvin);
const power = gain[i] * PHYS_GAIN * (l.art === 'rund' ? base : base * (coneCandela(l.lumen, cone) / base) ** 0.65);
this.data.set([l.x * M, l.y * M, l.z * M, spots.indexOf(i), ...c.map((v) => v * power), l.art === 'rund' ? 0 : l.art === 'linie' ? 2 : 1, ...l.dir, cone.co, l.half[0] * M, (l.half[2] || 0) * M, l.half[1] * M, cone.ci], i * 20);
const k = `${l.x}|${l.y}|${l.z}|${key}`; if (this.rowKeys[i] === k) return;
this.rowKeys[i] = k; rowsChanged = true; const row = wallRow(walls, l.x, l.z, l.y); const at = i * ROW * 8; this.data.set(reach(row, l.x, l.z).map((v) => v * M), i * 20 + 16);
for (let j = 0; j < row.length; j++) this.rows[at + j] = THREE.DataUtils.toHalfFloat(row[j]);
});
this.uniforms.lampData.value.needsUpdate = true; if (rowsChanged) this.uniforms.lampWalls.value.needsUpdate = true;
this.uniforms.lampCount.value = lamps.length;
this.casters.forEach((l, i) => { const s = lamps[spots[i]]; if (s) l.position.set(s.x * M, s.y * M, s.z * M); else l.position.set(0, -1000, 0); });   // unbenutzte weit weg: ihr Schattenbild ist leer
this.drawRooms(p, derived, lamps.map((l, i) => ({ ...l, lumen: l.lumen * gain[i] ** 1.2 })));   // Streulicht etwas stärker gebremst: Lichtinseln statt gleichmäßiger Helligkeit
this.halo.fill(lamps, (l) => (l.rid ? ceilingAt(derived, l.rid, l.x, l.z) : p.meta.height));
this.show();
}
drawRooms(p, derived, lamps) {
const { canvas } = this; if (!lamps.length) return;
const glow = roomGlow(p, derived, lamps); const rooms = Object.values(derived.rooms); const nischen = Object.values(derived.leibungen || {}).filter((g) => glow[g.rid]); const b = bounds([...rooms.flatMap((d) => d.center), ...nischen.flatMap((g) => g.umriss)]); const pad = 40;
const w = Math.ceil((b.x1 - b.x0 + 2 * pad) / TEXEL); const h = Math.ceil((b.y1 - b.y0 + 2 * pad) / TEXEL);
if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; this.uniforms.lampRooms.value.dispose(); this.uniforms.lampRooms.value = this.roomTexture(); }
const ctx = canvas.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
ctx.setTransform(1 / TEXEL, 0, 0, 1 / TEXEL, (pad - b.x0) / TEXEL, (pad - b.y0) / TEXEL); ctx.lineWidth = 8; ctx.lineJoin = 'round';
const css = (g) => `rgb(${g.map((v) => Math.round(255 * Math.min(1, Math.sqrt((v * PHYS_GAIN) / GLOW_MAX)))).join(',')})`;
for (const o of Object.values(p.openings)) {   // Laibung und Schwelle offener Durchgänge: Mittel beider Räume
const q = p.walls[o.wallId]; const { L, R } = derived.wallSides[o.wallId] || {}; if (o.kind !== 'open' || !L || !R) continue;
const A = p.nodes[q.a]; const B = p.nodes[q.b]; const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const at = (t) => [A.x + ((B.x - A.x) * t) / len, A.y + ((B.y - A.y) * t) / len];
ctx.save(); ctx.strokeStyle = css(glow[L].map((v, i) => (v + glow[R][i]) / 2)); ctx.lineWidth = q.thick + 2; ctx.beginPath(); ctx.moveTo(...at(o.pos)); ctx.lineTo(...at(o.pos + o.width)); ctx.stroke(); ctx.restore();
}
for (const d of rooms) { ctx.fillStyle = ctx.strokeStyle = css(glow[d.room.id]); ctx.beginPath(); for (const q of d.inner) ctx.lineTo(q.x, q.y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
for (const g of nischen) {   // Trichter-Leibungen am Fenster reichen über den Raum hinaus
ctx.fillStyle = ctx.strokeStyle = css(trichterGlow(g, glow[g.rid], lamps)); ctx.beginPath(); for (const [t, n] of [[g.pos - g.sl, 2], [g.pos + g.W + g.sr, 2], [g.pos + g.W + 3, g.D + 3], [g.pos - 3, g.D + 3]]) { const q = ort(g, t, n); ctx.lineTo(q.x, q.y); } ctx.closePath(); ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
}
this.uniforms.lampRooms.value.needsUpdate = true;
this.uniforms.lampBox.value.set((b.x0 - pad) * M, (b.y0 - pad) * M, 1 / (w * TEXEL * M), 1 / (h * TEXEL * M));
}
setMode({ direct, bounce, soft, warm = 1, halo, grow = 1, shadows, eye = null, cap = [0, 0] }) {
this.eye = eye; this.uniforms.lampCap.value.set(...cap);  this.uniforms.lampGain.value.set(direct, bounce, soft, warm); this.halo.material.uniforms.strength.value = halo; this.halo.material.uniforms.grow.value = grow; this.shadows = shadows; this.show(); }
show() { for (const l of this.casters) l.visible = this.shadows && this.lamps.length > 0 && !this.zusatz; this.halo.visible = this.lamps.length > 0; }
}

function halos(uniforms) {
const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
const attr = (name, n) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LAMPS * 5 * n), n); geo.setAttribute(name, q); return q; };
const place = attr('place', 4); const tint = attr('tint', 4); const home = attr('home', 4); geo.instanceCount = 0;   // Ort und Größe; Farbe und heller Kern (negativ: Radius des Leuchtkörpers, der Schein liegt davor); Nummer der Leuchte, Wandhöhe in ihrem Raum, Abstand zu ihrer Mitte
const mat = new THREE.ShaderMaterial({
transparent: true, depthWrite: false, uniforms: { strength: { value: 1 }, grow: { value: 1 }, lampWalls: uniforms.lampWalls },
vertexShader: /* glsl */`
attribute vec4 place; attribute vec4 tint; attribute vec4 home; uniform highp sampler2D lampWalls; uniform float grow; varying vec2 q; varying vec4 c;
void main() {
q = position.xy; c = tint;
vec3 w = cameraPosition - place.xyz; w.xz += home.zw; float far = max( length( w.xz ), 0.001 );
float wall = textureLod( lampWalls, vec2( atan( w.z, w.x ) / 6.2831853 + 0.5, ( home.x * 2.0 + 0.5 ) / ${(MAX_LAMPS * 2).toFixed(1)} ), 0.0 ).x;
bool hidden = wall > 1.0 / far && place.y + w.y / ( far * wall ) < home.y;
vec4 v = viewMatrix * vec4( place.xyz, 1.0 ); v.xyz *= 1.0 - min( 0.5, ( 0.1 + max( 0.0, - tint.w ) ) / length( v.xyz ) ); v.xy += position.xy * place.w * grow * ( hidden ? 0.0 : 1.0 );
gl_Position = projectionMatrix * v;
}`,
fragmentShader: /* glsl */`
uniform float strength; uniform float grow; varying vec2 q; varying vec4 c;
void main() {
float r = 1.0 - min( 1.0, length( q ) ); float core = max( 0.0, c.a ) * smoothstep( 1.0 - 0.28 / grow, 1.0 - 0.05 / grow, r );
gl_FragColor = vec4( mix( c.rgb, vec3( 1.0 ), 0.6 * core ), strength * ( 0.55 * r * r * r + 0.45 * core ) );
#include <colorspace_fragment>
}`,
});
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.raycast = () => {};
mesh.fill = (lamps, topAt) => {
let n = 0;
lamps.forEach((l, at) => {
if (l.band) return;   // Lichtbänder haben ihren eigenen Schein (lichtband3d.js)
const len = Math.hypot(...l.half); const parts = l.art === 'linie' ? Math.min(5, Math.max(1, Math.round(len / 20))) : 1; const size = Math.min(0.45, 0.16 + 0.011 * Math.sqrt(l.lumen)) * (l.art === 'spot' ? (l.form ? 0.28 : 0.55) : 1) * (l.schein ?? 1);   // form: Der Leuchtkörper ist selbst zu sehen, dann ohne hellen Kern und kleiner
for (let i = 0; i < parts; i++) { const k = parts > 1 ? ((i + 0.5) / parts) * 2 - 1 : 0; const dx = l.half[0] * k * M; const dz = l.half[1] * k * M; place.setXYZW(n, l.x * M + dx, l.y * M, l.z * M + dz, size); tint.setXYZW(n, ...lampColor(l.kelvin), l.art === 'linie' || l.form ? -(l.body || 0) * M : 1); home.setXYZW(n, at, topAt(l) * M, dx, dz); n++; }
});
geo.instanceCount = n; place.needsUpdate = tint.needsUpdate = home.needsUpdate = true;
};
return mesh;
}

const SOFT = 14;             // cm: Breite des weichen Rands
const PX = 3;                // cm je Bildpunkt
function stand(it) {
if (!Array.isArray(it.schatten)) return it; const [fx, fy, g] = it.schatten; const r = ((it.rot || 0) * Math.PI) / 180; const x = fx * it.w; const y = fy * it.d;
return { x: it.x + x * Math.cos(r) - y * Math.sin(r), y: it.y + x * Math.sin(r) + y * Math.cos(r), w: it.w * g, d: it.d * g, rot: it.rot };
}
export class ContactShade {
constructor() {
this.group = new THREE.Group(); this.canvas = document.createElement('canvas'); this.key = '';
this.mat = new THREE.MeshBasicMaterial({ color: '#2a1f16', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}
staerke(v) { for (const m of [this.mat, ...(this.nischen || [])]) m.opacity = v; }
update(p, derived) {
for (const m of [...this.group.children]) { m.geometry.dispose(); if (m.material !== this.mat) { m.material.map.dispose(); m.material.dispose(); } this.group.remove(m); }
this.nischen = []; const nische = (map) => { const m = this.mat.clone(); m.map = map; m.side = THREE.DoubleSide; this.nischen.push(m); return m; }; for (const m of trichterSchatten(p, derived, nische)) this.group.add(m);
const rooms = Object.values(derived.rooms); const items = Object.values(p.items).filter((it) => !it.walk && it.schatten !== false && it.h > 3 && (it.y0 || 0) < 12);
if (!rooms.length || !items.length) return;
const rugs = new Set(Object.values(p.items).filter((it) => it.h <= 2 && (it.bau || String(it.model).startsWith('real-'))).map((it) => roomAt(derived, it)));
const b = bounds(rooms.flatMap((d) => d.center)); const w = Math.max(1, Math.ceil((b.x1 - b.x0) / PX)); const h = Math.max(1, Math.ceil((b.y1 - b.y0) / PX));
const polys = items.flatMap((it) => { const on = rooms.find((d) => Math.abs(floorZ(d.room) - itemBase(p, derived, it)) < 1); return on ? itemPolys(stand(it)) : []; });
const key = JSON.stringify([b, polys]);
if (key !== this.key) {
this.key = key; const { canvas } = this; canvas.width = w; canvas.height = h; const ctx = canvas.getContext('2d');
ctx.shadowColor = 'rgba(0,0,0,1)'; ctx.shadowBlur = (SOFT * 2) / PX; ctx.shadowOffsetX = w * 3; ctx.fillStyle = '#000'; ctx.beginPath();
for (const q of polys) { q.forEach((c, i) => ctx[i ? 'lineTo' : 'moveTo']((c.x - b.x0) / PX - w * 3, (c.y - b.y0) / PX)); ctx.closePath(); }
ctx.fill();
this.mat.map?.dispose(); this.mat.map = new THREE.CanvasTexture(canvas); this.mat.map.flipY = false; this.mat.map.generateMipmaps = false; this.mat.map.minFilter = THREE.LinearFilter; this.mat.needsUpdate = true;
}
for (const d of rooms) {
const pos = []; const uv = []; const y = (floorZ(d.room) + (rugs.has(d.room.id) ? 1.8 : 0.5)) * M;   // auf einem Teppich liegt der Schatten auf dem Teppich
for (const t of THREE.ShapeUtils.triangulateShape(d.inner.map((q) => new THREE.Vector2(q.x, q.y)), [])) for (const i of [t[0], t[2], t[1]]) { const q = d.inner[i]; pos.push(q.x * M, y, q.y * M); uv.push((q.x - b.x0) / (w * PX), (q.y - b.y0) / (h * PX)); }
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
const m = new THREE.Mesh(geo, this.mat); m.renderOrder = 1; m.raycast = () => {}; this.group.add(m);
}
}
}
