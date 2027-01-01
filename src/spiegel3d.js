import * as THREE from 'three';

const MAX = 2;               // so viele Spiegel je Bild
const PX = 1024;             // höchste Auflösung eines Spiegelbilds

export class Spiegelbilder {
constructor(ohne = () => []) { this.ohne = ohne; this.ziele = []; this.cam = new THREE.PerspectiveCamera(); this.nr = -1; this.zahl = 0; this.aktiv = false; this.plaetze = 0; }
leeren() { this.plaetze = 0; }
einrichten(inst) { inst.traverse((o) => { if (o.isMesh && o.material.name === 'spiegel') this.spiegel(o); }); }
spiegel(o) {
const uniforms = { bild: { value: null }, lage: { value: new THREE.Matrix4() }, richtung: { value: new THREE.Vector3() }, da: { value: 0 } }; const alt = o.material; const m = alt.clone(); m.envMapIntensity = alt.envMapIntensity; m.userData = { ...alt.userData, lamps: undefined };
const vorher = alt.userData.patch;
m.userData.patch = (shader) => {
vorher?.(shader); Object.assign(shader.uniforms, { spiegelBild: uniforms.bild, spiegelLage: uniforms.lage, spiegelN: uniforms.richtung, spiegelDa: uniforms.da });
shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 spiegelLage; varying vec4 vSpiegel;').replace('#include <project_vertex>', '#include <project_vertex>\nvSpiegel = spiegelLage * modelMatrix * vec4( transformed, 1.0 );');
shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D spiegelBild; uniform vec3 spiegelN; uniform float spiegelDa; varying vec4 vSpiegel;').replace('#include <opaque_fragment>', 'if ( spiegelDa > 0.5 && dot( ( vec4( normal, 0.0 ) * viewMatrix ).xyz, spiegelN ) > 0.95 ) outgoingLight = texture2DProj( spiegelBild, vSpiegel ).rgb * 0.93;\n#include <opaque_fragment>');
};
m.onBeforeCompile = m.userData.patch; m.customProgramCacheKey = () => `spiegel${m.userData.lamps ? '+lampen' : ''}`; o.material = m; o.castShadow = false;
const { n, p } = ebene(o.geometry); const platz = this.plaetze++;
o.onBeforeRender = (renderer, scene, camera) => { if (!this.aktiv) this.zeichnen(renderer, scene, camera, o, n, p, uniforms, platz); };
}
zeichnen(renderer, scene, camera, o, n0, p0, uniforms, platz) {
uniforms.da.value = 0; if (this.nr !== renderer.info.render.frame) { this.nr = renderer.info.render.frame; this.zahl = 0; }
const n = n0.clone().transformDirection(o.matrixWorld); uniforms.richtung.value.copy(n); const p = p0.clone().applyMatrix4(o.matrixWorld); const auge = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
if (n.dot(auge.clone().sub(p)) <= 0.001 || this.zahl >= MAX || platz >= 8) return;
this.zahl++; const cam = this.cam; const spiegeln = (v) => v.addScaledVector(n, -2 * n.dot(v.clone().sub(p)));
const dreh = new THREE.Matrix4().extractRotation(camera.matrixWorld); const blick = new THREE.Vector3(0, 0, -1).applyMatrix4(dreh).add(auge);
cam.position.copy(spiegeln(auge.clone())); cam.up.set(0, 1, 0).applyMatrix4(dreh).reflect(n); cam.lookAt(spiegeln(blick)); cam.far = camera.far; cam.near = camera.near; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
uniforms.lage.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
const e = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p).applyMatrix4(cam.matrixWorldInverse); const c = new THREE.Vector4(e.normal.x, e.normal.y, e.normal.z, e.constant); const P = cam.projectionMatrix.elements; const q = new THREE.Vector4((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1 - 0.002; P[14] = c.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
const g = renderer.getDrawingBufferSize(new THREE.Vector2()); const f = Math.min(1, PX / Math.max(g.x, g.y)); const w = Math.round(g.x * f); const h = Math.round(g.y * f);
const ziel = this.ziele[platz] ||= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); if (ziel.width !== w || ziel.height !== h) ziel.setSize(w, h);
const alt = renderer.getRenderTarget(); const sm = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; this.aktiv = true; const weg = [o, ...this.ohne()].filter((q) => q.visible); for (const q of weg) q.visible = false;
renderer.setRenderTarget(ziel); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(alt); this.nr = renderer.info.render.frame;
this.aktiv = false; for (const q of weg) q.visible = true; renderer.shadowMap.needsUpdate = sm; uniforms.bild.value = ziel.texture; uniforms.da.value = 1;
}
}
function ebene(geo) {
const P = geo.attributes.position; const I = geo.index; const [a, b, c, u] = Array.from({ length: 4 }, () => new THREE.Vector3()); const flaechen = new Map(); const anzahl = I ? I.count : P.count; const nr = (i) => (I ? I.getX(i) : i);
for (let i = 0; i < anzahl; i += 3) {
a.fromBufferAttribute(P, nr(i)); b.fromBufferAttribute(P, nr(i + 1)); c.fromBufferAttribute(P, nr(i + 2)); u.copy(b).sub(a).cross(c.sub(a)); const g = u.length(); if (g < 1e-12) continue; u.divideScalar(g);
const k = [u.x, u.y, u.z].map((v) => Math.round(v * 40)).join(); const f = flaechen.get(k) || { g: 0, n: new THREE.Vector3(), p: a.clone() }; if (a.dot(u) > f.p.dot(u)) f.p.copy(a); f.g += g; f.n.addScaledVector(u, g); flaechen.set(k, f);
}
const f = [...flaechen.values()].map((q) => ({ ...q, n: q.n.normalize() })).sort((x, y) => (y.g * (1 + 0.1 * y.n.z)) - (x.g * (1 + 0.1 * x.n.z)))[0]; return f || { n: new THREE.Vector3(0, 0, 1), p: new THREE.Vector3() };
}
