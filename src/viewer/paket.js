
const FELDER = ['v', 'seq', 'nodes', 'walls', 'openings', 'rooms', 'items', 'skylights', 'strips', 'elec', 'materials', 'meta', 'roof', 'sockel', 'palette'];
export function bereinigen(projekt) {
const p = {};
for (const k of FELDER) if (projekt[k] !== undefined) p[k] = JSON.parse(JSON.stringify(projekt[k]));
for (const it of Object.values(p.items || {})) delete it.name;
for (const m of p.materials || []) delete m.name;
return { ...p, id: 'viewer', name: 'Wohnung' };
}

export function packen(plan, dateien) {
const kopf = new TextEncoder().encode(JSON.stringify({ v: 1, plan, dateien: Object.entries(dateien).map(([pfad, b]) => [pfad, b.length]) }));
const teile = Object.values(dateien);
const out = new Uint8Array(4 + kopf.length + teile.reduce((s, b) => s + b.length, 0));
new DataView(out.buffer).setUint32(0, kopf.length, true); out.set(kopf, 4);
let o = 4 + kopf.length;
for (const b of teile) { out.set(b, o); o += b.length; }
return out;
}

export function entpacken(bytes) {
const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
const kopf = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
if (kopf.v !== 1) throw new Error('Unbekanntes Paket');
const dateien = {};
let o = 4 + n;
for (const [pfad, len] of kopf.dateien) { dateien[pfad] = bytes.subarray(o, o + len); o += len; }
return { plan: kopf.plan, dateien };
}
