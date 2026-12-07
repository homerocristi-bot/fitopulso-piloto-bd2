// módulo falso con la misma interfaz que ps/fp-powersync.js, contra el servidor simulado
const S = "http://localhost:8091"; const K = "fp-piloto-bd2-auth";
const t = { inicio: performance.now() }; let abierto = false;
const uid = () => localStorage.getItem(K); const H = () => ({ "x-user": uid() || "" });
const j = async (r) => { const b = await r.json(); if (!r.ok) throw new Error(b.error || r.status); return b; };
export const crear = (org) => ({
  nombre: "falso", async salud() { if (!uid()) throw new Error("sin sesión"); return j(await fetch(S + "/salud")); },
  async tieneOriginal(sha) { return (await fetch(`${S}/orig/${org}/${sha}`, { method: "HEAD", headers: H() })).status === 200; },
  async subirOriginal(sha, blob) { return j(await fetch(`${S}/orig/${org}/${sha}`, { method: "PUT", body: blob, headers: H() })); },
  async bajarOriginal(sha) { const r = await fetch(`${S}/orig/${org}/${sha}`, { headers: H() }); if (!r.ok) throw new Error("no está"); return r.blob(); },
  async guardarRegistro(reg) { const r = await fetch(`${S}/guardar/${org}`, { method: "POST", body: JSON.stringify(reg), headers: H() }); const b = await r.json(); if (!r.ok) throw new Error("el servidor rechazó el registro: " + b.error); return b; },
  async listarRegistros() { return j(await fetch(`${S}/registros/${org}`, { headers: H() })); },
});
export async function entrar(email, password) { t.entrar = performance.now(); const b = await j(await fetch(S + "/login", { method: "POST", body: JSON.stringify({ email }) })); localStorage.setItem(K, b.uid); abierto = true; t.sincronizado = performance.now(); return b.uid; }
export async function salir() { localStorage.removeItem(K); abierto = false; }
export async function usuario() { return uid(); }
export async function acceso(org) { if (!uid()) return null; try { const a = await j(await fetch(`${S}/acceso/${org}`, { headers: H() })); a.orgs = { "u-ana-0001": ["org-a"], "u-tito-001": a.miembro ? ["org-a"] : [], "u-beto-001": ["org-b"] }[uid()]; return a; } catch (e) { return null; } }
export async function estado() { const e = await (await fetch(S + "/estado")).json(); return { abierto: !!uid(), conectado: navigator.onLine, error: "", registros: e.regs, capas: e.capas, cola: 0, rechazos: [], log: [], tiempos_ms: {}, listo_desde_entrar_ms: t.entrar ? Math.round(t.sincronizado - t.entrar) : null }; }
export async function reconectar() {} export const token = async () => uid();
