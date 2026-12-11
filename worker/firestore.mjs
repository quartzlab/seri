// Firestore REST bağdaştırıcısı: core.mjs'in kullandığı firebase-admin alt kümesi (collection/where/doc/get/set/update).
// Kimlik: servis hesabı JSON'u (FIREBASE_SA) ile OAuth erişim anahtarı (RS256 JWT), süre dolana kadar bellekte tutulur.
import { b64u } from './webpush.mjs';
const enc = new TextEncoder();
export const DEL = Symbol('sil');

let tok = null;
async function token(sa, fetchFn) {
  if (tok && tok.exp > Date.now() + 60e3 && tok.sa === sa.client_email) return tok.v;
  const now = Math.floor(Date.now() / 1000);
  const h = b64u.enc(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const p = b64u.enc(enc.encode(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64u.enc(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(h + '.' + p)));
  const r = await fetchFn('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${h}.${p}.${sig}` });
  const j = await r.json();
  if (!j.access_token) throw new Error('erişim anahtarı alınamadı: ' + JSON.stringify(j).slice(0, 200));
  tok = { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, sa: sa.client_email };
  return tok.v;
}

const ts = ms => ({ toMillis: () => ms, toDate: () => new Date(ms) });
export function decode(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return ts(Date.parse(v.timestampValue));
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return fields(v.mapValue.fields);
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('bytesValue' in v) return v.bytesValue;
  return null;
}
const fields = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, decode(v)]));
export function encode(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (typeof x === 'string') return { stringValue: x };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (x instanceof Date) return { timestampValue: x.toISOString() };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(encode) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, encode(v)])) } };
}
// alan yolu: basit adlar olduğu gibi, diğerleri ters tırnakla
const seg = s => /^[A-Za-z_][A-Za-z_0-9]*$/.test(s) ? s : '`' + s.replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`';

export function firestore(sa, fetchFn = fetch) {
  const base = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
  const call = async (url, opt = {}) => {
    const r = await fetchFn(url, { ...opt, headers: { Authorization: 'Bearer ' + await token(sa, fetchFn), 'Content-Type': 'application/json' } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`Firestore ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return r.json();
  };
  const snap = (path, d) => ({ id: path.split('/').pop(), exists: !!d, data: () => (d ? fields(d.fields) : undefined), ref: doc(path) });
  function patch(path, data, mask, mustExist) {
    const q = new URLSearchParams();
    for (const m of mask || []) q.append('updateMask.fieldPaths', m);
    if (mustExist) q.set('currentDocument.exists', 'true');
    return call(`${base}/${path}?${q}`, { method: 'PATCH', body: JSON.stringify({ fields: encode(data).mapValue.fields }) });
  }
  function doc(path) {
    return {
      get: async () => snap(path, await call(`${base}/${path}`)),
      set: (data, o) => patch(path, data, o && o.merge ? Object.keys(data).map(seg) : null),
      update: upd => {
        const data = {}, mask = [];
        for (const [k, v] of Object.entries(upd)) {
          const parts = k.split('.');
          mask.push(parts.map(seg).join('.'));
          if (v === DEL) continue;
          let o = data;
          for (const p of parts.slice(0, -1)) o = o[p] = o[p] || {};
          o[parts.at(-1)] = v;
        }
        return patch(path, data, mask, true);
      },
    };
  }
  function collection(path) {
    const query = filters => ({
      get: async () => {
        const i = path.lastIndexOf('/'), parent = i < 0 ? '' : '/' + path.slice(0, i), id = path.slice(i + 1);
        const sq = { from: [{ collectionId: id }] };
        if (filters.length) sq.where = { fieldFilter: { field: { fieldPath: filters[0][0] }, op: { '>': 'GREATER_THAN', '==': 'EQUAL', '<': 'LESS_THAN' }[filters[0][1]], value: encode(filters[0][2]) } };
        const rows = (await call(`${base}${parent}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: sq }) })) || [];
        const docs = rows.filter(r => r.document).map(r => snap(r.document.name.split('/documents/')[1], r.document));
        return { size: docs.length, docs, forEach: f => docs.forEach(f) };
      },
    });
    return { ...query([]), where: (f, op, v) => query([[f, op, v]]) };
  }
  return { doc, collection };
}
