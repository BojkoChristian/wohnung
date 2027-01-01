const KOPF = [0x57, 0x48, 0x4e, 0x47, 1];
export const RUNDEN = 600000;

export const istVerschluesselt = (b) => KOPF.every((v, i) => b[i] === v);

async function schluessel(passwort, salz) {
const roh = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: RUNDEN }, roh, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const durch = async (bytes, strom) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(strom)).arrayBuffer());

export async function verschluesseln(bytes, passwort) {
if (!passwort) throw new Error('Ohne Passwort wird nicht verschlüsselt');
const salz = crypto.getRandomValues(new Uint8Array(16)); const iv = crypto.getRandomValues(new Uint8Array(12));
const geheim = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new Uint8Array(KOPF) }, await schluessel(passwort, salz), await durch(bytes, new CompressionStream('gzip')));
const out = new Uint8Array(KOPF.length + 28 + geheim.byteLength);
out.set(KOPF); out.set(salz, 5); out.set(iv, 21); out.set(new Uint8Array(geheim), 33);
return out;
}

export class FalschesPasswort extends Error {}

export async function entschluesseln(bytes, passwort) {
if (!istVerschluesselt(bytes)) throw new Error('Kein verschlüsseltes Paket');
const k = await schluessel(passwort, bytes.subarray(5, 21));
let klar;
try { klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(21, 33), additionalData: new Uint8Array(KOPF) }, k, bytes.subarray(33)); } catch { throw new FalschesPasswort('Das Passwort passt nicht.'); }
return durch(klar, new DecompressionStream('gzip'));
}
