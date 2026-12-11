// In-memory stand-ins for Netlify Blobs and the push service.
export function installFakes() {
  const stores = new Map();
  globalThis.__nt365Store = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      async get(key, opts) { if (!m.has(key)) return null; const v = m.get(key); return opts && opts.type === 'json' ? JSON.parse(v) : v; },
      async setJSON(key, v) { m.set(key, JSON.stringify(v)); },
      async delete(key) { m.delete(key); },
      async list() { return { blobs: [...m.keys()].map(key => ({ key })) }; }
    };
  };
  const sent = [];
  const gone = new Set();
  globalThis.__nt365SendPush = async (sub, body) => {
    if (gone.has(sub.endpoint)) { const e = new Error('gone'); e.statusCode = 410; throw e; }
    sent.push({ endpoint: sub.endpoint, payload: JSON.parse(body) });
  };
  return { stores, sent, gone };
}

export const post = (url, body) => new Request(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
export const sub = (n) => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: 'p' + n, auth: 'a' + n } });
