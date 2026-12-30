/* Lagring mot GitHub-repoet.
   Data ligger i data/*.json og bilder i images/. Appen leser og skriver dem gjennom GitHubs API
   med en tilgangsnøkkel som bare ligger på denne enheten. Uten nøkkel kan appen lese, men ikke lagre.
   Endringer legges i en kø (også uten nett) og sendes når det går. Ved lagring hentes nyeste fil først,
   så endringer fra en annen enhet ikke overskrives. */
(() => {
  const GH = { owner: "salvesen-jajaja", repo: "kokeboka", branch: "main" };
  const FILES = { recipes: "data/recipes.json", pantry: "data/pantry.json", shop: "data/handleliste.json" };
  const SINGLE = { "pantry/home": "pantry", "lists/handleliste": "shop" };
  const API = `https://api.github.com/repos/${GH.owner}/${GH.repo}/contents/`;
  const RAW = `https://raw.githubusercontent.com/${GH.owner}/${GH.repo}/${GH.branch}/`;
  const LS = { token: "kb-gh-token", cache: "kb-gh-cache", queue: "kb-gh-queue" };
  const get = k => { try { return localStorage.getItem(k) } catch { return null } };
  const setLS = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch {} };
  const copy = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));

  let cache = {}; try { cache = JSON.parse(get(LS.cache) || "{}") } catch {}
  let queue = []; try { queue = JSON.parse(get(LS.queue) || "[]") } catch {}
  for (const o of queue) if (o.op === "set" && !("base" in o)) o.legacy = true;  /* fra eldre appversjon */
  for (const f of Object.keys(FILES)) cache[f] = cache[f] || { data: f === "recipes" ? {} : null, sha: null };
  const save = () => { setLS(LS.cache, JSON.stringify(cache)); setLS(LS.queue, JSON.stringify(queue)) };

  /* ---------- status ---------- */
  const status = { state: "idle", text: "", at: null };
  const statusSubs = new Set();
  function setStatus(state, text) { Object.assign(status, { state, text, at: new Date() }); statusSubs.forEach(f => { try { f({ ...status, pending: queue.length, token: !!token() }) } catch {} }) }
  const token = () => get(LS.token);

  /* ---------- tekst <-> base64 ---------- */
  const b64enc = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) };
  const b64dec = b => { const s = atob(b.replace(/\n/g, "")), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u };
  const encText = t => b64enc(new TextEncoder().encode(t));
  const decText = b => new TextDecoder().decode(b64dec(b));

  async function gh(path, opts = {}) {
    const t = token(); if (!t) throw Object.assign(new Error("Ingen nøkkel"), { code: "no_token" });
    const r = await fetch(API + path + (opts.method ? "" : `?ref=${GH.branch}&t=${Date.now()}`), {
      ...opts, cache: "no-store",
      headers: { Authorization: `Bearer ${t}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}) }
    });
    if (r.status === 404 && !opts.method) return null;
    if (!r.ok) throw Object.assign(new Error(`GitHub ${r.status}`), { status: r.status });
    return r.json();
  }
  async function readRemote(f) {
    if (token()) {
      const j = await gh(FILES[f]);
      if (!j) return { data: f === "recipes" ? {} : null, sha: null };
      return { data: JSON.parse(decText(j.content)), sha: j.sha };
    }
    const r = await fetch(FILES[f] + "?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) throw new Error(FILES[f] + " " + r.status);
    return { data: await r.json(), sha: null };
  }

  /* ---------- operasjoner ---------- */
  /* Tre-veis fletting: bare det DU endret (ours mot base) legges oppå det som ligger i GitHub nå (theirs).
     Da overskriver ikke en enhet med gammel data endringer gjort et annet sted (en annen enhet eller Claude). */
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const isObj = x => x && typeof x === "object" && !Array.isArray(x);
  function merge3(base, ours, theirs) {
    if (same(ours, base)) return copy(theirs === undefined ? ours : theirs);
    if (theirs === undefined || same(theirs, base)) return copy(ours);
    if (isObj(base) && isObj(ours) && isObj(theirs)) {
      const out = {};
      for (const k of new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])) {
        if (!(k in ours) && k in base) continue;                         /* vi slettet feltet */
        if (!(k in theirs) && k in base && same(ours[k], base[k])) continue; /* de slettet, vi rørte det ikke */
        const v = merge3(base[k], ours[k], theirs[k]); if (v !== undefined) out[k] = v;
      }
      return out;
    }
    if (Array.isArray(base) && Array.isArray(ours) && Array.isArray(theirs)) {
      const prim = a => a.every(x => typeof x !== "object");
      if (prim(base) && prim(ours) && prim(theirs)) {                    /* mengde, f.eks. «have» */
        const add = ours.filter(x => !base.includes(x)), del = base.filter(x => !ours.includes(x));
        return [...new Set([...theirs.filter(x => !del.includes(x)), ...add])];
      }
      const idOf = x => isObj(x) ? (x.id ?? x.key ?? x.navn) : undefined;
      if ([...base, ...ours, ...theirs].every(x => idOf(x) !== undefined)) { /* lister med id, f.eks. flasker */
        const B = new Map(base.map(x => [idOf(x), x])), O = new Map(ours.map(x => [idOf(x), x]));
        const out = [];
        for (const t of theirs) { const id = idOf(t);
          if (B.has(id) && !O.has(id)) continue;                         /* vi fjernet den */
          out.push(O.has(id) ? merge3(B.get(id), O.get(id), t) : t); }
        for (const o of ours) { const id = idOf(o); if (!B.has(id) && !theirs.some(t => idOf(t) === id)) out.push(o) }
        return out;
      }
    }
    return copy(ours);
  }
  /* Endringer lagret av en eldre appversjon har ingen «base». De flettes forsiktig: ingenting fjernes, nye ting legges til. */
  function union(ours, theirs) {
    if (theirs === undefined) return copy(ours);
    if (isObj(ours) && isObj(theirs)) { const out = copy(theirs); for (const k of Object.keys(ours)) out[k] = union(ours[k], theirs[k]); return out }
    if (Array.isArray(ours) && Array.isArray(theirs)) {
      const idOf = x => isObj(x) ? (x.id ?? x.key ?? x.navn) : undefined;
      if ([...ours, ...theirs].every(x => typeof x !== "object")) return [...new Set([...theirs, ...ours])];
      if ([...ours, ...theirs].every(x => idOf(x) !== undefined)) {
        const out = theirs.map(t => { const o = ours.find(x => idOf(x) === idOf(t)); return o ? union(o, t) : copy(t) });
        for (const o of ours) if (!theirs.some(t => idOf(t) === idOf(o))) out.push(copy(o));
        return out;
      }
    }
    return copy(ours);
  }
  function applyOp(data, op) {
    if (op.file === "recipes") {
      const d = data || {};
      if (op.op === "delete") delete d[op.key];
      else if (op.op === "merge") d[op.key] = { ...(d[op.key] || {}), ...copy(op.data) };
      else d[op.key] = op.base !== undefined ? merge3(op.base, op.data, d[op.key]) : op.legacy ? union(op.data, d[op.key]) : copy(op.data);
      return d;
    }
    if (op.op === "merge") return { ...(data || {}), ...copy(op.data) };
    return op.base !== undefined && op.base !== null ? merge3(op.base, op.data, data) : op.legacy ? union(op.data, data) : copy(op.data);
  }
  const view = f => queue.filter(o => o.file === f).reduce(applyOp, copy(cache[f].data));

  /* ---------- lyttere ---------- */
  const subs = new Set();
  const tell = () => subs.forEach(g => setTimeout(g, 0));
  const snap = (id, d, pending) => ({ id, exists: d != null, data: () => copy(d), metadata: { hasPendingWrites: !!pending, fromCache: false } });

  function enqueue(op) {
    if (op.op === "set") {                       /* husk hva endringen bygget på, så den kan flettes med nyere data */
      const prev = queue.find(o => o.file === op.file && o.op === "set" && (op.file !== "recipes" || o.key === op.key));
      op.base = prev ? prev.base : copy(op.file === "recipes" ? (cache.recipes.data || {})[op.key] : cache[op.file].data);
      if (op.base === undefined) delete op.base;
    }
    if (op.file === "recipes" || op.op === "merge") queue.push(op);
    else { queue = queue.filter(o => o.file !== op.file); queue.push(op) }   /* hele dokumentet erstattes: bare siste teller */
    save(); tell(); scheduleFlush();
  }

  function doc(path) {
    const [col, id] = path.split("/");
    if (col === "recipes") return {
      id,
      onSnapshot(cb) { const g = () => cb(snap(id, (view("recipes") || {})[id])); subs.add(g); g(); return () => subs.delete(g) },
      async set(d) { enqueue({ file: "recipes", op: "set", key: id, data: d, t: Date.now() }) },
      async update(d) { enqueue({ file: "recipes", op: "merge", key: id, data: d, t: Date.now() }) },
      async delete() { enqueue({ file: "recipes", op: "delete", key: id, t: Date.now() }) }
    };
    const f = SINGLE[path]; if (!f) throw new Error("Ukjent dokument: " + path);
    return {
      id,
      onSnapshot(cb) { const g = () => cb(snap(id, view(f), false)); subs.add(g); g(); return () => subs.delete(g) },
      async set(d) { enqueue({ file: f, op: "set", data: d, t: Date.now() }) },
      async update(d) { enqueue({ file: f, op: "merge", data: d, t: Date.now() }) }
    };
  }
  const newId = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const db = {
    doc,
    collection: c => ({
      doc: id => doc(c + "/" + (id || newId())),
      onSnapshot(cb) {
        const g = () => { const all = view("recipes") || {}; cb({ docs: Object.keys(all).map(k => snap(k, all[k])) }) };
        subs.add(g); g(); return () => subs.delete(g);
      }
    })
  };

  /* ---------- sending ---------- */
  let flushTimer = null, flushing = false;
  function scheduleFlush(ms = 900) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, ms) }
  async function flush() {
    if (flushing || !queue.length) return;
    if (!token()) { setStatus("offline", "Ikke koblet til GitHub. Endringene ligger lagret her til du legger inn nøkkelen."); return }
    if (!navigator.onLine) { setStatus("offline", "Uten nett. Endringene sendes når du er på nett igjen."); return }
    flushing = true; setStatus("saving", "Lagrer …");
    try {
      for (const f of [...new Set(queue.map(o => o.file))]) {
        for (let attempt = 0; attempt < 3; attempt++) {
          const ops = queue.filter(o => o.file === f); if (!ops.length) break;
          const remote = await readRemote(f);
          const data = ops.reduce(applyOp, remote.data);
          const body = { message: `App: oppdaterer ${FILES[f]}`, content: encText(JSON.stringify(data, null, 1) + "\n"), branch: GH.branch, ...(remote.sha ? { sha: remote.sha } : {}) };
          try {
            const res = await gh(FILES[f], { method: "PUT", body: JSON.stringify(body) });
            cache[f] = { data, sha: res.content.sha };
            queue = queue.filter(o => !ops.includes(o)); save(); break;
          } catch (e) { if ((e.status === 409 || e.status === 422) && attempt < 2) continue; throw e }
        }
      }
      setStatus("ok", "Alt er lagret i GitHub."); tell();
    } catch (e) {
      setStatus("error", e.status === 401 ? "Nøkkelen er ugyldig eller utløpt. Lag en ny under innstillinger." : e.status === 403 || e.status === 404 ? "Nøkkelen har ikke skrivetilgang til repoet." : "Kunne ikke lagre. Prøver igjen snart.");
      if (!(e.status === 401 || e.status === 403 || e.status === 404)) scheduleFlush(20000);
    } finally { flushing = false; if (queue.length && status.state === "ok") scheduleFlush() }
  }

  /* ---------- henting ---------- */
  let lastRefresh = 0;
  async function refresh(force) {
    if (!force && Date.now() - lastRefresh < 15000) return;
    lastRefresh = Date.now();
    try {
      const res = await Promise.all(Object.keys(FILES).map(async f => [f, await readRemote(f)]));
      let changed = false;
      for (const [f, r] of res) if (r.sha !== cache[f].sha || JSON.stringify(r.data) !== JSON.stringify(cache[f].data)) { cache[f] = r; changed = true }
      save(); if (changed) tell();
      if (!queue.length) setStatus(token() ? "ok" : "readonly", token() ? "Alt er lagret i GitHub." : "Kun lesing. Legg inn nøkkel for å lagre endringer.");
      if (queue.length) flush();
    } catch (e) {
      setStatus(e.status === 401 ? "error" : "offline", e.status === 401 ? "Nøkkelen er ugyldig eller utløpt." : "Får ikke kontakt med GitHub. Viser sist lagrede data.");
    }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refresh() });
  window.addEventListener("online", () => { refresh(true); flush() });
  setInterval(() => { if (document.visibilityState === "visible") refresh() }, 60000);

  /* ---------- bilder ---------- */
  const assets = {
    async upload(blob) {
      if (!token()) throw Object.assign(new Error("Legg inn GitHub-nøkkel for å lagre bilder."), { code: "no_token" });
      const type = blob.type || "image/jpeg", ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
      const path = `images/app-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.${ext}`;
      const u8 = new Uint8Array(await blob.arrayBuffer());
      setStatus("saving", "Laster opp bilde …");
      await gh(path, { method: "PUT", body: JSON.stringify({ message: `App: nytt bilde ${path}`, content: b64enc(u8), branch: GH.branch }) });
      localUrls.set(path, URL.createObjectURL(blob));
      setStatus("ok", "Bildet er lagret i GitHub.");
      return { id: path, url: path, sizeBytes: u8.length, contentType: type };
    }
  };
  /* Nye bilder er i repoet med en gang, men GitHub Pages bruker litt tid før de vises. Til da brukes lokal kopi eller råfilen. */
  const localUrls = new Map();
  document.addEventListener("error", e => {
    const img = e.target; if (!(img instanceof HTMLImageElement)) return;
    const src = img.getAttribute("src") || ""; if (!/^images\//.test(src) || img.dataset.fb) return;
    img.dataset.fb = "1"; img.src = localUrls.get(src) || RAW + src;
  }, true);

  /* ---------- lagre/dele filer (oppskriftskort) ---------- */
  const downloads = {
    async save({ filename, data }) {
      const file = new File([data], filename, { type: data.type || "image/png" });
      if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return } catch (e) { if (e.name === "AbortError") throw Object.assign(e, { code: "declined" }) }
      }
      const a = document.createElement("a"), u = URL.createObjectURL(file);
      a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
    }
  };

  /* ---------- offentlig ---------- */
  const ready = (async () => { await refresh(true); return true })();
  window.kbStore = {
    GH, status: () => ({ ...status, pending: queue.length, token: !!token() }),
    onStatus(f) { statusSubs.add(f); f(window.kbStore.status()); return () => statusSubs.delete(f) },
    async setToken(t) {
      setLS(LS.token, t || null);
      if (!t) { setStatus("readonly", "Nøkkelen er fjernet. Kun lesing."); return true }
      try { const r = await fetch(`https://api.github.com/repos/${GH.owner}/${GH.repo}`, { headers: { Authorization: `Bearer ${t}`, Accept: "application/vnd.github+json" } });
        const j = await r.json(); if (!r.ok) throw new Error(r.status);
        if (!j.permissions?.push) { setStatus("error", "Nøkkelen kan lese, men ikke skrive til repoet. Gi den «Contents: Read and write»."); return false }
      } catch { setStatus("error", "Nøkkelen ble ikke godtatt av GitHub."); return false }
      await refresh(true); await flush(); return true;
    },
    syncNow: async () => { await refresh(true); await flush() },
    pending: () => queue.length
  };
  window.claude = { use: async n => { await ready; return n === "db" ? db : n === "assets" ? assets : n === "downloads" ? downloads : null } };
})();
