// IndexedDB: perfis, caminhadas, descobertas, config. Tudo fica só neste celular.
const LOJAS = ['perfis', 'caminhadas', 'descobertas', 'config'];

export function abrir(nome = 'trilha') {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(nome, 1);
    r.onupgradeneeded = () => { for (const l of LOJAS) if (!r.result.objectStoreNames.contains(l)) r.result.createObjectStore(l, { keyPath: 'id' }); };
    r.onerror = () => erro(r.error);
    r.onsuccess = () => {
      const db = r.result;
      const tx = (loja, modo, f) => new Promise((ok2, erro2) => {
        const t = db.transaction(loja, modo), s = t.objectStore(loja), q = f(s);
        t.oncomplete = () => ok2(q && 'result' in q ? q.result : undefined);
        t.onerror = () => erro2(t.error);
      });
      ok({
        get: (loja, id) => tx(loja, 'readonly', (s) => s.get(id)),
        put: (loja, obj) => tx(loja, 'readwrite', (s) => s.put(obj)),
        apagar: (loja, id) => tx(loja, 'readwrite', (s) => s.delete(id)),
        todos: (loja) => tx(loja, 'readonly', (s) => s.getAll()),
        apagarTudo: async () => { for (const l of LOJAS) await tx(l, 'readwrite', (s) => s.clear()); },
        conf: async (k, padrao) => { const v = await tx('config', 'readonly', (s) => s.get(k)); return v ? v.v : padrao; },
        setConf: (k, v) => tx('config', 'readwrite', (s) => s.put({ id: k, v })),
      });
    };
  });
}
