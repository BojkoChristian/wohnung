import * as THREE from 'three';
import { View3D } from '../view3d.js';
import { MaterialLib } from '../materials.js';
import { blobToCanvas } from '../tiles.js';
import { migrate, Store, itemModels, BUILTIN_MODELS } from '../model.js';
import { deriveAll } from '../rooms.js';
import { syncCabinets } from '../cabinet.js';
import { syncLeuchten } from '../leuchten.js';
import { walkMove } from '../levels.js';
import { entpacken } from './paket.js';
import { startBlick } from './blick.js';
import { grundriss, zoombar } from './grundriss.js';
import { istVerschluesselt, entschluesseln, FalschesPasswort } from './krypto.js';

const $ = (id) => document.getElementById(id);
const MERKEN = 'wohnung:passwort';
const gemerkt = { lesen: () => { try { return localStorage.getItem(MERKEN); } catch { return null; } }, setzen: (v) => { try { if (v) localStorage.setItem(MERKEN, v); else localStorage.removeItem(MERKEN); } catch { /* privater Modus: dann eben ohne */ } } };

async function oeffnen(bytes) {
let ausLink = location.hash.slice(1);
try { ausLink = decodeURIComponent(ausLink); } catch { /* so wie es ist */ }
for (const passwort of [ausLink, gemerkt.lesen()]) {
if (!passwort) continue;
try { return await entschluesseln(bytes, passwort); } catch (e) { if (!(e instanceof FalschesPasswort)) throw e; }
}
gemerkt.setzen(null);
const form = $('start'); const feld = $('passwort'); const meldung = $('meldung');
$('info').hidden = true; form.hidden = false;
if (ausLink) meldung.textContent = 'Das Passwort im Link passt nicht.';
return new Promise((fertig, fehler) => {
form.onsubmit = async (e) => {
e.preventDefault();
if (!feld.value) return;
$('auf').disabled = true; meldung.textContent = 'Wird geöffnet …';
try {
const klar = await entschluesseln(bytes, feld.value);
if ($('merken').checked) gemerkt.setzen(feld.value);
feld.value = ''; feld.blur(); form.hidden = true; $('info').hidden = false;
fertig(klar);
} catch (err) {
if (!(err instanceof FalschesPasswort)) return fehler(err);
meldung.textContent = 'Das passt noch nicht. Bitte noch einmal versuchen.'; feld.select();
}
$('auf').disabled = false;
};
});
}

function ausPaket(dateien) {
const urls = new Map();
const finde = (url) => {
const pfad = String(url).replace(/^\.\//, '');
if (!dateien[pfad]) return url;
if (!urls.has(pfad)) urls.set(pfad, URL.createObjectURL(new Blob([dateien[pfad]], { type: pfad.endsWith('.webp') ? 'image/webp' : '' })));
return urls.get(pfad);
};
const netz = window.fetch.bind(window);
window.fetch = (url, opt) => netz(typeof url === 'string' ? finde(url) : url, opt);
THREE.DefaultLoadingManager.setURLModifier(finde);
}

async function start() {
const antwort = await fetch(new URLSearchParams(location.search).get('paket') || 'wohnung.wohnung', { cache: 'no-cache' });   // neuer Stand kommt sofort an
if (!antwort.ok) throw new Error('Paket fehlt');
let bytes = new Uint8Array(await antwort.arrayBuffer());
if (istVerschluesselt(bytes)) bytes = await oeffnen(bytes);
const { plan, dateien } = entpacken(bytes);
ausPaket(dateien);

const store = new Store(migrate(plan), (q) => { const d = deriveAll(q); syncCabinets(q, d); syncLeuchten(q, d); return d; });
const lib = new MaterialLib();
const view = new View3D($('gl'), lib);
const zeichnen = () => view.update(store.p, store.derived, { ceiling: !!view.walk });
for (const m of store.p.materials) if (m.photo) {
const r = await fetch(`assets/tiles/${m.id}.jpg`).catch(() => null);
if (r?.ok) lib.setImage(m.id, await blobToCanvas(await r.blob()));
}
const modelle = new Set(Object.values(store.p.items).flatMap((it) => (BUILTIN_MODELS[it.model] ? itemModels(it) : [])));
await Promise.all([...modelle].map(async (id) => {
if (!BUILTIN_MODELS[id]) return;
try { const r = await fetch(BUILTIN_MODELS[id]); if (r.ok) await view.addModel(id, await r.arrayBuffer()); } catch { /* ohne Modell bleibt der Quader */ }
}));
lib.onLoaded = zeichnen;
zeichnen();
vonOben(view, store.p);
raumliste(view, store, zeichnen);
kopfleiste(view, store);
gehen(view, store);
$('info').hidden = true;
await view.werk.fertig();
window.__viewer = { view, store };
}

function raumliste(view, store, zeichnen) {
const leiste = $('leiste');
const knopf = (text, tu) => {
const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-pressed', 'false');
b.onclick = () => { tu(); for (const q of leiste.children) q.setAttribute('aria-pressed', String(q === b)); };
leiste.append(b); return b;
};
knopf('Von oben', () => {
if (view.walk) { view.stopWalk(); zeichnen(); }
vonOben(view, store.p);
}).setAttribute('aria-pressed', 'true');
for (const id of Object.keys(store.derived.rooms)) {
const name = store.p.rooms[id]?.name;
if (!name) continue;
knopf(name, () => hinein(view, store, id, zeichnen));
}
}

function hinein(view, store, id, zeichnen) {
if (view.walk) view.stopWalk();
view.walk = {};                 // zeichnen() baut dann mit Decke
zeichnen();
view.walk = null;
const asp = view.camera.aspect; const fov = asp < 1 ? 86 : 70;
const b = startBlick(store.p, store.derived, id, 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * asp));
view.startWalk(store.p, store.derived, b);
Object.assign(view.walk, { yaw: b.yaw, pitch: b.pitch, eye: b.eye });
mitFinger(view);
view.camera.fov = fov; view.camera.updateProjectionMatrix();
view.applyWalk();
hinweis();
}

function hinweis() {
try { if (localStorage.getItem('wohnung:hinweis')) return; localStorage.setItem('wohnung:hinweis', '1'); } catch { /* dann jedes Mal */ }
$('hinweis').hidden = false;
setTimeout(hinweisWeg, 8000);
}
const hinweisWeg = () => { $('hinweis').hidden = true; };

function mitFinger(view) {
const w = view.walk; const el = view.renderer.domElement; const wieApp = w.pm;
el.removeEventListener('pointermove', wieApp);
w.pm = (e) => {
if (e.pointerType !== 'touch' || !w.drag) { wieApp(e); return; }
wieApp({ clientX: 2 * w.drag.x - e.clientX, clientY: 2 * w.drag.y - e.clientY });   // gespiegelte Bewegung
w.drag = { x: e.clientX, y: e.clientY };
};
el.addEventListener('pointermove', w.pm);
}

function gehen(view, store) {
const el = view.renderer.domElement; const strahl = new THREE.Raycaster();
let ab = null; let lauf = 0;
el.addEventListener('pointerdown', (e) => { cancelAnimationFrame(lauf); ab = e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; });
el.addEventListener('pointerup', (e) => {
if (!view.walk || !ab || !e.isPrimary || Math.hypot(e.clientX - ab.x, e.clientY - ab.y) > 10 || e.timeStamp - ab.t > 500) return;
const r = el.getBoundingClientRect();
strahl.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), view.camera);
const treffer = strahl.intersectObjects([view.group, view.modelGroup], true).find((h) => [h.object.material].flat().every((m) => !m.transparent && m.colorWrite !== false));
if (!treffer || !treffer.face) return;
const n = treffer.face.normal.clone().transformDirection(treffer.object.matrixWorld);
if (Math.abs(n.y) < 0.7 || treffer.point.y > view.camera.position.y - 0.6) return;   // nur Boden, Stufen, Podeste
hinweisWeg();
hin(view, store, { x: treffer.point.x * 100, y: treffer.point.z * 100 }, (id) => { lauf = id; });
});
}

function hin(view, store, ziel, merke) {
const w = view.walk; let vorher = performance.now();
const schritt = (jetzt) => {
if (view.walk !== w) return;
const dt = Math.min(0.05, Math.max(0, (jetzt - vorher) / 1000)); vorher = jetzt;
const dx = ziel.x - w.x; const dy = ziel.y - w.y; const rest = Math.hypot(dx, dy);
const weit = Math.min(rest, (40 + Math.min(rest, 100) * 2) * dt);   // weich ankommen
if (rest < 3) return;
const P = walkMove(store.p, store.derived, { x: w.x, y: w.y }, { x: w.x + (dx / rest) * weit, y: w.y + (dy / rest) * weit }, 22, 20, w.eye);
if (weit > 0 && Math.hypot(P.x - w.x, P.y - w.y) < weit * 0.1) return;   // steht an
w.x = P.x; w.y = P.y; view.applyWalk();
merke(requestAnimationFrame(schritt));
};
merke(requestAnimationFrame(schritt));
}

function kopfleiste(view, store) {
const licht = $('licht'); const knopf = $('planknopf'); const blatt = $('plan'); const zurueck = zoombar(blatt);
licht.onclick = () => {
const abend = licht.getAttribute('aria-pressed') !== 'true';
licht.setAttribute('aria-pressed', String(abend)); licht.textContent = abend ? 'Tag' : 'Abend';
view.setLighting(abend ? 'abend' : 'tag');
};
knopf.onclick = () => {
const auf = blatt.hidden; hinweisWeg();
blatt.hidden = !auf;
if (auf) { blatt.replaceChildren(grundriss(store.p, store.derived, { breite: blatt.clientWidth - 16, hoehe: blatt.clientHeight - 16 })); zurueck(); }
knopf.setAttribute('aria-pressed', String(auf)); knopf.textContent = auf ? 'Schließen' : 'Grundriss';
$('leiste').hidden = licht.hidden = auf;
};
$('kopf').hidden = false;
}

function vonOben(view, p) {
const ns = Object.values(p.nodes); const xs = ns.map((n) => n.x / 100); const ys = ns.map((n) => n.y / 100);
const bx = Math.max(...xs) - Math.min(...xs); const by = Math.max(...ys) - Math.min(...ys);
const cx = (Math.max(...xs) + Math.min(...xs)) / 2; const cz = (Math.max(...ys) + Math.min(...ys)) / 2;
const asp = view.camera.aspect; const quer = (asp < 1) === (bx > by);   // um 90° drehen
const [breit, hoch] = quer ? [by, bx] : [bx, by];
const h = Math.max(breit / asp, hoch) / (2 * Math.tan((view.camera.fov * Math.PI) / 360)) * 1.12 + 2.5;
view.controls.target.set(cx, 0, cz);
view.camera.position.set(cx + (quer ? h * 0.25 : 0), h, cz + (quer ? 0 : h * 0.25));
view.controls.update(); view.dirty();
}

start().catch((e) => { console.error(e); $('start').hidden = true; $('info').hidden = false; $('info').textContent = `Geht nicht: ${e.message}`; });
