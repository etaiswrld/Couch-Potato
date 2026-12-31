/* Couch Potato phone app: unlocks the encrypted data with your password, then stands in for
   Claude's data layer so the dashboard code runs unchanged (view only). */
(function () {
  const KEY_STORE = 'cp-key-v1';
  let resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });
  let DATA = null;

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

  async function deriveRaw(password, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return crypto.subtle.deriveBits({name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256'}, base, 256);
  }
  async function decrypt(blob, raw) {
    if (blob.v === 2) {
      const outer = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
      const pk8 = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(blob.keys.iv)}, outer, b64(blob.keys.priv));
      const priv = await crypto.subtle.importKey('pkcs8', pk8, {name: 'RSA-OAEP', hash: 'SHA-256'}, false, ['decrypt']);
      raw = await crypto.subtle.decrypt({name: 'RSA-OAEP'}, priv, b64(blob.ek));
    }
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(blob.iv)}, key, b64(blob.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  async function getJson(name) {
    const r = await fetch(name + '?t=' + Date.now(), {cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  /* v1: the data is locked with the password's key directly.
     v2: the data is locked to key.json's public key; the password's key opens the private half. */
  async function fetchBlob() {
    const blob = await getJson('data.enc.json');
    if (blob.v === 2) { blob.keys = await getJson('key.json'); blob.salt = blob.keys.salt; }
    return blob;
  }

  /* read-only stand-in for claude.use('db') */
  const snap = (id, data) => ({id, exists: data != null, data: () => data});
  const db = {
    doc: (path) => ({
      get: async () => {
        const [col, id] = path.split('/');
        if (col === 'datasets') { const d = DATA.datasets[id]; return snap(id, d ? d.meta : null); }
        const c = DATA[col] || {};
        return snap(id, c[id] || null);
      },
      set: async () => { throw new Error('View only on your phone'); },
      delete: async () => { throw new Error('View only on your phone'); },
      onSnapshot: () => () => {}
    }),
    collection: (name) => ({
      onSnapshot: (cb) => {
        const c = DATA[name] || {};
        cb({docs: Object.entries(c).map(([id, v]) => snap(id, v))});
        return () => {};
      },
      get: async () => ({docs: Object.entries(DATA[name] || {}).map(([id, v]) => snap(id, v))})
    })
  };
  window.claude = {use: (name) => (name === 'db' ? ready.then(() => db) : Promise.resolve(null))};

  /* the dataset files: dash-shim fetches /_blob/<id>; answer those from the decrypted data */
  const realFetch = window.fetch.bind(window);
  window.fetch = (url, opts) => {
    const m = typeof url === 'string' && url.match(/^\/_blob\/(.+)$/);
    if (m && DATA) {
      const d = DATA.datasets[m[1]];
      if (d) return Promise.resolve(new Response(d.text, {status: 200}));
      return Promise.resolve(new Response('', {status: 404}));
    }
    return realFetch(url, opts);
  };

  function start(data) {
    DATA = data;
    document.documentElement.classList.add('cp-open');
    const lock = document.getElementById('cp-lock');
    if (lock) lock.remove();
    const asOf = document.getElementById('cp-asof');
    if (asOf && data.at) asOf.textContent = 'Updated ' + new Date(data.at).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
    resolveReady();
  }

  async function tryStored() {
    const saved = localStorage.getItem(KEY_STORE);
    if (!saved) return false;
    try { start(await decrypt(await fetchBlob(), b64(saved))); return true; }
    catch (e) { console.error(e); localStorage.removeItem(KEY_STORE); return false; }
  }

  async function unlock(ev) {
    ev.preventDefault();
    const input = document.getElementById('cp-pass'), msg = document.getElementById('cp-msg'), btn = document.getElementById('cp-go');
    msg.textContent = ''; btn.disabled = true; btn.textContent = 'Opening…';
    try {
      const blob = await fetchBlob();
      const raw = await deriveRaw(input.value, b64(blob.salt));
      const data = await decrypt(blob, raw);
      try { localStorage.setItem(KEY_STORE, toB64(raw)); } catch (e) {}
      start(data);
    } catch (e) {
      console.error(e);
      msg.textContent = e && e.name === 'OperationError' ? 'Wrong password. Try again.' : 'Couldn\u2019t load. Check your connection.';
      btn.disabled = false; btn.textContent = 'Open';
      input.select();
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('cp-form').addEventListener('submit', unlock);
    document.getElementById('cp-lockout') && document.getElementById('cp-lockout').addEventListener('click', () => { localStorage.removeItem(KEY_STORE); location.reload(); });
    if (!(await tryStored())) {
      document.getElementById('cp-lock').hidden = false;
      document.getElementById('cp-pass').focus();
    }
  });
})();
