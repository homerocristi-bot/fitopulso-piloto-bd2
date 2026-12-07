// Adaptador A (Supabase + PowerSync) del contrato de sync.js de FitoPulso Captura.
// - Identidad: Supabase Auth (sesión guardada por supabase-js; el JWT lo valida PowerSync contra el JWKS de GoTrue).
// - Escrituras: cada guardarRegistro entra a la cola persistente de PowerSync (tabla insertOnly "subidas");
//   el conector la sube con la RPC guardar_registro (permiso, original inmutable y fusión de capas en el servidor).
//   Un rechazo permanente se anota y se descarta (si no, bloquea la cola); el app reintenta en su próxima sync.
// - Lecturas: registros y capas llegan por Sync Streams (sólo organizaciones con membresía no revocada).
// - Originales: Supabase Storage '<org>/<sha256>'; la huella la recalcula el servidor (Edge Function verificar-original).
import { PowerSyncDatabase, Schema, Table, column, UpdateType } from "@powersync/web";
import { createClient } from "@supabase/supabase-js";

const CFG = { supa: "https://oswkboslwmbacaolpool.supabase.co", ps: "https://6b169298cccfdb19994deb5c.powersync.journeyapps.com", clave: "sb_publishable_nekb_G_-x08MnZHnFzXUhA_denThNMD" }; // proyecto piloto fitopulso-ng-piloto (clave publicable, no secreta)
const BUCKET = "originales";
const schema = new Schema({
  registros: new Table({ org_id: column.text, autor: column.text, original: column.text, doc: column.text, rev: column.integer }),
  capas: new Table({ registro_id: column.text, org_id: column.text, campo: column.text, capa: column.text, creado: column.text }),
  membresias: new Table({ usuario_id: column.text, org_id: column.text, rol: column.text, revocada: column.integer }),
  subidas: new Table({ org_id: column.text, reg_id: column.text, reg: column.text }, { insertOnly: true }),
  resultados: new Table({ rev: column.integer, error: column.text, en: column.text }, { localOnly: true }),
});
const supabase = createClient(CFG.supa, CFG.clave, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "fp-piloto-bd2-auth" } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PERMANENTE = (e) => e && typeof e.code === "string" && /^(42501|P0001|P0002|22|23|PGRST)/.test(e.code);
const log = []; const L = (...a) => { log.push(new Date().toISOString() + " " + a.join(" ")); if (log.length > 300) log.shift(); };
const t = { inicio: performance.now() };

const connector = {
  async fetchCredentials() {
    const { data } = await supabase.auth.getSession();
    return data.session ? { endpoint: CFG.ps, token: data.session.access_token } : null;
  },
  async uploadData(db) {
    const tx = await db.getNextCrudTransaction(); if (!tx) return;
    for (const op of tx.crud) {
      if (op.table !== "subidas" || op.op !== UpdateType.PUT) continue;
      const { data, error } = await supabase.rpc("guardar_registro", { p_org: op.opData.org_id, p_reg: JSON.parse(op.opData.reg) });
      if (error) {
        if (!PERMANENTE(error)) { L("subida falló (se reintenta)", error.message); throw new Error(error.message || "fallo de red"); }
        L("RECHAZADO", op.opData.reg_id, error.code, error.message);
        await db.execute("INSERT OR REPLACE INTO resultados (id, rev, error, en) VALUES (?,?,?,?)", [op.id, null, error.code + " " + error.message, new Date().toISOString()]);
        continue;
      }
      await db.execute("INSERT OR REPLACE INTO resultados (id, rev, error, en) VALUES (?,?,?,?)", [op.id, data.rev, null, new Date().toISOString()]);
    }
    await tx.complete();
  },
};

let db = null, abriendo = null;
function abrir() {
  return (abriendo = abriendo || (async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { abriendo = null; throw new Error("sin sesión: falta iniciar sesión"); }
    db = new PowerSyncDatabase({ schema, database: { dbFilename: "fp-piloto-bd2-" + data.session.user.id + ".sqlite" } });
    const t0abrir = Date.now(); await db.init(); t.db = performance.now();
    db.registerListener({ statusChanged: (s) => { if (s.connected && !t.conectado) t.conectado = performance.now(); if (s.lastSyncedAt && s.lastSyncedAt.getTime() >= t0abrir && !t.sincronizado) t.sincronizado = performance.now(); /* primera sincronización completa de esta sesión */ } });
    db.connect(connector, { retryDelayMs: 2000, crudUploadThrottleMs: 100 }); // no se espera: sin red la app sigue
    return db;
  })());
}
// reconexión explícita: tras reabrir la app sin señal, el teléfono puede quedar desconectado aunque vuelva la red
export async function reconectar() {
  await abrir(); L("reconectar");
  try { await db.disconnect(); } catch (e) { L("disconnect:", e.message); }
  db.connect(connector, { retryDelayMs: 2000, crudUploadThrottleMs: 100 });
}
const errorPS = () => { const f = db?.currentStatus?.dataFlowStatus; const e = f?.downloadError || f?.uploadError; return e ? (e.message || String(e)) : ""; };
async function conectado(ms = 15000) {
  await abrir(); let t0 = Date.now();
  while (!db.currentStatus.connected && Date.now() - t0 < 6000) await sleep(100);
  if (!db.currentStatus.connected) { await reconectar(); t0 = Date.now(); while (!db.currentStatus.connected && Date.now() - t0 < ms) await sleep(100); }
  if (!db.currentStatus.connected) { const e = errorPS(); throw new Error("PowerSync sin conexión" + (e ? " (" + e + ")" : "") + (log.length ? " · " + log[log.length - 1].slice(25) : "")); }
}
async function rpc(fn, args) { const { data, error } = await supabase.rpc(fn, args); if (error) throw new Error(error.code + " " + error.message); return data; }

function adaptador(org) {
  return {
    nombre: "Supabase + PowerSync (" + org + ")",
    async salud() { await conectado(); return { ok: true, nombre: "supabase+powersync", version: 1 }; },
    async tieneOriginal(sha) { return (await rpc("estado_original", { p_org: org, p_sha: sha })).estado === "ok"; },
    async subirOriginal(sha, blob) {
      const { error } = await supabase.storage.from(BUCKET).upload(org + "/" + sha, blob, { upsert: false, contentType: blob.type || "application/octet-stream" });
      if (error && !/exists|Duplicate|409/i.test(error.message + " " + (error.statusCode || ""))) throw new Error("Storage: " + error.message);
      // el servidor recalcula la huella (Edge Function verificar-original); se devuelve la suya para que la app la compare
      const v = await supabase.functions.invoke("verificar-original", { body: { ruta: org + "/" + sha } });
      if (v.data && (v.data.estado === "ok" || v.data.estado === "rechazado")) return { sha256: v.data.sha256, bytes: v.data.bytes, estado: v.data.estado };
      if (v.error) L("verificar-original:", v.error.message || v.error);
      for (let i = 0; i < 300; i++) {
        const e = await rpc("estado_original", { p_org: org, p_sha: sha });
        if (e.estado === "ok" || e.estado === "rechazado") return { sha256: e.sha256, bytes: e.bytes, estado: e.estado };
        await sleep(200);
      }
      throw new Error("el servidor no verificó la huella a tiempo");
    },
    async bajarOriginal(sha) {
      const { data, error } = await supabase.storage.from(BUCKET).download(org + "/" + sha);
      if (error) throw new Error("no está en el servidor (" + error.message + ")"); return data;
    },
    async guardarRegistro(reg) {
      await abrir(); const id = crypto.randomUUID();
      await db.execute("INSERT INTO subidas (id, org_id, reg_id, reg) VALUES (?,?,?,?)", [id, org, reg.id, JSON.stringify(reg)]);
      for (let i = 0; i < 400; i++) {
        const r = await db.getOptional("SELECT rev, error FROM resultados WHERE id = ?", [id]);
        if (r) { if (r.error) throw new Error("el servidor rechazó el registro: " + r.error); return { id: reg.id, rev: reg.rev, rev_servidor: r.rev }; }
        await sleep(150);
      }
      throw new Error("el registro quedó en la cola de PowerSync; se subirá al volver la conexión");
    },
    async listarRegistros() {
      await conectado(); const t0 = new Date();
      await db.waitForFirstSync();
      for (let i = 0; i < 40 && (db.currentStatus.dataFlowStatus?.uploading || db.currentStatus.dataFlowStatus?.downloading || !(db.currentStatus.lastSyncedAt >= t0)); i++) await sleep(100);
      const regs = await db.getAll("SELECT * FROM registros WHERE org_id = ?", [org]);
      const capas = await db.getAll("SELECT * FROM capas WHERE org_id = ? ORDER BY creado", [org]);
      return regs.map((r) => {
        const x = { ...JSON.parse(r.doc), id: r.id, rev: r.rev, original: JSON.parse(r.original), transcripciones: [], lecturas: [], revisiones: [] };
        for (const c of capas) if (c.registro_id === r.id) x[c.campo].push(JSON.parse(c.capa));
        return x;
      });
    },
  };
}

const cache = {};
export const crear = (org) => (cache[org] = cache[org] || adaptador(org));
// cerrar la base local de PowerSync del usuario actual (al cambiar de usuario o al salir)
async function cerrar() {
  const d = db; db = null; abriendo = null; for (const k of ["db", "conectado", "sincronizado"]) delete t[k];
  if (d) { try { await d.disconnect(); } catch (e) {} try { await d.close(); } catch (e) {} }
}
export async function entrar(email, password) {
  t.entrar = performance.now(); // C8: el tiempo de apertura se mide desde el toque de «Entrar», no desde la carga de la página
  const previo = (await supabase.auth.getSession()).data.session?.user.id;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error;
  if (previo && previo !== data.user.id) { L("cambio de usuario"); await cerrar(); t.entrar = performance.now(); }
  t.sesion = performance.now();
  await abrir(); return data.user.id;
}
export async function salir() { await cerrar(); await supabase.auth.signOut(); }
export async function usuario() { return (await supabase.auth.getSession()).data.session?.user.id || null; }
// acceso a una organización según las membresías sincronizadas: null si todavía no hay datos del servidor
export async function acceso(org) {
  if (!db || !db.currentStatus.hasSynced) return null;
  const m = await db.getOptional("SELECT rol FROM membresias WHERE org_id = ? AND (revocada IS NULL OR revocada = 0)", [org]);
  const otras = await db.getAll("SELECT org_id FROM membresias WHERE (revocada IS NULL OR revocada = 0) ORDER BY org_id");
  return { miembro: !!m, rol: m ? m.rol : null, orgs: otras.map((x) => x.org_id) };
}
export async function estado() {
  const s = db?.currentStatus;
  const n = async (q, p = []) => (db ? (await db.get(q, p)).n : null);
  return { abierto: !!db, conectado: !!s?.connected, error: errorPS(), ultimo: s?.lastSyncedAt?.toISOString?.() || null, tiempos_ms: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)])), listo_desde_entrar_ms: t.entrar != null && t.sincronizado > t.entrar ? Math.round(t.sincronizado - t.entrar) : null,
    registros: await n("SELECT count(*) n FROM registros"), capas: await n("SELECT count(*) n FROM capas"), cola: await n("SELECT count(*) n FROM ps_crud"),
    rechazos: db ? await db.getAll("SELECT id, error FROM resultados WHERE error IS NOT NULL") : [], log: log.slice(-30) };
}
export const token = async () => (await supabase.auth.getSession()).data.session?.access_token;
