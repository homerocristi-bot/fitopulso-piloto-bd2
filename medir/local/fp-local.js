/* Adaptador «terreno sin base» (NG-FP-7): misma interfaz que ps/fp-medir.js, pero TODO queda en el teléfono (IndexedDB)
   y se respalda como paquete JSON (formato fitopulso_ng_paquete_v1) compatible con el núcleo ng (lugares, recursos, hechos, vínculos).
   Solución TRANSITORIA autorizada por el Director (08-12-2026): nada se sube a la base alojada; el paquete se incorpora después tal cual.
   Reglas: solo agregar (add, nunca put/delete); corregir = hecho de anulación; cada registro lleva su SHA-256. */
/* ?prueba usa otra base del teléfono: una prueba en casa nunca se mezcla con los datos reales del predio */
const DBN = new URLSearchParams(location.search).has("prueba") ? "fp-terreno-prueba" : "fp-terreno", VER = 1;
let db = null;
function abrir() {
  if (db) return Promise.resolve(db);
  return new Promise((res, rej) => {
    const r = indexedDB.open(DBN, VER);
    r.onupgradeneeded = () => { const d = r.result;
      d.createObjectStore("lugares", { keyPath: "id" }); d.createObjectStore("recursos", { keyPath: "id" });
      const h = d.createObjectStore("hechos", { keyPath: "id" }); h.createIndex("tipo", "tipo");
      d.createObjectStore("vinculos", { keyPath: "clave" }); d.createObjectStore("meta", { keyPath: "k" }); };
    r.onsuccess = () => { db = r.result; res(db); }; r.onerror = () => rej(r.error);
  });
}
const tx = async (st, modo, f) => { const d = await abrir(); return new Promise((res, rej) => { const t = d.transaction(st, modo); let out; Promise.resolve(f(t)).then((v) => (out = v)); t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("transacción abortada")); }); };
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const todos = (st) => tx([st], "readonly", (t) => req(t.objectStore(st).getAll()));
const meta = async (k) => (await tx(["meta"], "readonly", (t) => req(t.objectStore("meta").get(k))))?.v ?? null;
const setMeta = (k, v) => tx(["meta"], "readwrite", (t) => { t.objectStore("meta").put({ k, v }); });   // meta es configuración, no registro

/* ---- huella: JSON canónico (claves ordenadas, sin espacios) → SHA-256 hex ---- */
export function canon(v) { if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  return JSON.stringify(v); }
export async function sha256(txt) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
const sinSha = (r) => { const { sha256: _s, clave: _c, ...x } = r; return x; };
async function sellar(r) { return { ...r, sha256: await sha256(canon(sinSha(r))) }; }

/* ---- agregar (nunca reemplaza) ---- */
async function agregar(st, r) { const s = await sellar(r); if (st === "vinculos") s.clave = [s.de, s.relacion, s.a_hecho || "", s.a_recurso || "", s.a_fuente || "", s.a_caso || ""].join("|");
  await tx([st], "readwrite", (t) => { t.objectStore(st).add(s); }); avisar(); return s; }
const uid = (p) => p + "_" + crypto.randomUUID();
const ahora = () => new Date().toISOString();

/* ---- identidad: responsable escrito una vez; organización y predio desde la ficha oficial ---- */
export async function ficha() { return meta("ficha"); }
export async function cargarFicha(txt) {
  const f = JSON.parse(txt);
  if (f.formato !== "fitopulso_ficha_predio_v1" || !f.empresa?.id || !f.predio?.id || !Array.isArray(f.sectores) || !f.sectores.length) throw new Error("No es una ficha de predio válida");
  const { sha256: s, ...cuerpo } = f; if (s && s !== (await sha256(canon(cuerpo)))) throw new Error("La ficha está alterada (SHA-256 distinto)");
  const ya = await meta("ficha"); if (ya && ya.predio.id !== f.predio.id) throw new Error("Este teléfono ya tiene otro predio: " + ya.predio.nombre);
  const L = new Map((await todos("lugares")).map((l) => [l.id, l]));
  const nuevos = [{ id: f.empresa.id, org_id: f.empresa.id, padre: null, nivel: "org", codigo: f.empresa.codigo || f.empresa.id, nombre: f.empresa.nombre },
    { id: f.predio.id, org_id: f.empresa.id, padre: f.empresa.id, nivel: "predio", codigo: f.predio.codigo, nombre: f.predio.nombre },
    ...f.sectores.map((x) => ({ id: x.id, org_id: f.empresa.id, padre: f.predio.id, nivel: "sector", codigo: x.codigo, nombre: x.nombre || "Sector " + x.codigo }))];
  for (const l of nuevos) if (!L.has(l.id)) await agregar("lugares", l);
  await setMeta("ficha", { empresa: f.empresa, predio: f.predio, sectores: f.sectores, fuente: f.fuente || null, sha256: s || null }); return f;
}
let ses = null;
export async function entrar(nombre) { nombre = String(nombre || "").trim(); if (nombre.length < 3) throw new Error("Escriba nombre y apellido del responsable"); await setMeta("responsable", nombre); ses = { uid: nombre }; return nombre; }
export async function salir() {}   // los datos se quedan: no se borran al salir
export async function sesion() { const n = await meta("responsable"); const f = await meta("ficha"); return n && f ? { uid: n } : null; }
export async function membresia() { const f = await meta("ficha"); return f ? { org_id: f.empresa.id, rol: "asesor" } : null; }
export async function esperarDatos() { return true; }
const cbs = []; const avisar = () => cbs.forEach((f) => { try { f(); } catch (e) {} });
export async function cambios(cb) { cbs.push(cb); return () => {}; }
export async function reconectar() {}
async function responsable() { return (await meta("responsable")) || "?"; }

/* ---- lectura en la forma que usa la app ---- */
async function anulados() { const v = await todos("vinculos"); return new Set(v.filter((x) => x.relacion === "anula").map((x) => x.a_hecho)); }
export async function puntos(org) {
  const L = await todos("lugares"); const H = await todos("hechos"); const x = await anulados();
  return L.filter((l) => l.nivel === "punto" && l.org_id === org).map((l) => { const alta = H.filter((h) => h.lugar_id === l.id && h.tipo === "observacion" && h.datos?.evento === "alta_punto" && !x.has(h.id)).pop();
    return { id: l.id, org_id: l.org_id, sector: l.padre, codigo: l.codigo, ref: l.nombre || "", nave: l.nave, linea: l.linea, poste: l.poste, lat: l.lat, lon: l.lon, precision_m: alta?.datos?.precision_m ?? null, libre: 0, orden: alta ? Date.parse(alta.hecho_en) : 0 }; })
    .sort((a, b) => a.orden - b.orden);
}
export async function sectores() { const f = await meta("ficha"); return f ? f.sectores : []; }
export async function calibraciones() { return []; }   // Pino: sin calibración de campo todavía
export async function mediciones(org, desde) {
  const H = await todos("hechos"); const V = await todos("vinculos"); const x = await anulados();
  const notas = (id) => V.filter((v) => v.a_hecho === id && v.relacion === "se_basa_en").map((v) => H.find((h) => h.id === v.de)).filter((h) => h && h.tipo === "nota" && !x.has(h.id)).map((h) => h.texto).join(" · ") || null;
  const riegos = H.filter((h) => h.tipo === "riego" && !x.has(h.id));
  return H.filter((h) => h.tipo === "medicion_suelo" && h.org_id === org && h.hecho_en >= desde && !x.has(h.id)).map((h) => {
    const r = riegos.filter((r) => r.lugar_id === h.datos.sector_id && r.hecho_en <= h.hecho_en).sort((a, b) => (a.hecho_en < b.hecho_en ? 1 : -1))[0];
    return { id: h.id, punto_id: h.lugar_id, prof: h.datos.prof, hum: h.datos.hum_raw / 10, ce: h.datos.ce_raw / 1000, temp: h.datos.temp_raw / 10, medido_en: h.hecho_en,
      min_riego: r ? Math.round((Date.parse(h.hecho_en) - Date.parse(r.hecho_en)) / 60000) : null, nota: notas(h.id) }; }).sort((a, b) => (a.medido_en < b.medido_en ? -1 : 1));
}
export async function ultimoRiego(org, sector) { const x = await anulados();
  const r = (await todos("hechos")).filter((h) => h.tipo === "riego" && h.lugar_id === sector && !x.has(h.id)).sort((a, b) => (a.hecho_en < b.hecho_en ? 1 : -1))[0];
  return r ? { id: r.id, ts: r.hecho_en, origen: r.datos.informado_por, sector } : null; }
export async function misRiegos() { return []; }

/* ---- escritura ---- */
async function instrumento(org, nombre) { const id = "rec_" + org + "_" + String(nombre).replace(/[^A-Za-z0-9-]/g, "");
  if (!(await todos("recursos")).some((r) => r.id === id)) await agregar("recursos", { id, org_id: org, tipo: "instrumento", nombre,
    detalle: { sonda: "THC-S RS-485", firmware_declarado: "FW04-B2", calibracion: "de fábrica, sin ajuste de campo", trama: "V,hum×10,ce×1000,temp×10" } });
  return id; }
export async function guardarMedicion(org, m) {
  const yo = await responsable(); const id = uid("med"); const rec = await instrumento(org, m.instrumento || "FitoPocket");
  const h = await agregar("hechos", { id, org_id: org, lugar_id: m.punto_id, ciclo_id: null, tipo: "medicion_suelo", etapa: "observado", naturaleza: "original",
    hecho_en: m.medido_en, autor: yo, origen: "instrumento", texto: "Medición " + (m.codigo || "") + " " + m.prof + " cm",
    datos: { prof: m.prof, hum_raw: m.hum_raw, ce_raw: m.ce_raw, temp_raw: m.temp_raw, unidades: { hum_raw: "0,1 % vol.", ce_raw: "µS/cm (÷1000 = dS/m)", temp_raw: "0,1 °C" },
      promedio: { hum: m.hum, ce: m.ce, temp: m.temp }, n_lecturas: m.n_lecturas, instrumento: m.instrumento, calibracion: "de fábrica (THC-S), sin ajuste de campo",
      como: m.como, sector_id: m.sector, guardado_en: ahora() } });
  await agregar("vinculos", { de: id, relacion: "usa", a_recurso: rec, autor: yo, creado: ahora() });
  if (m.riego_id) await agregar("vinculos", { de: id, relacion: "informado_por", a_hecho: m.riego_id, autor: yo, creado: ahora() });
  return h;
}
export async function anular(org, _tabla, ref, motivo) { const yo = await responsable(); const H = await todos("hechos"); const d = H.find((h) => h.id === ref); if (!d) throw new Error("No existe " + ref);
  const id = uid("anu"); await agregar("hechos", { id, org_id: d.org_id, lugar_id: d.lugar_id, ciclo_id: null, tipo: "anulacion", etapa: null, naturaleza: "decision", hecho_en: ahora(), autor: yo, origen: "persona", texto: "Corrección: " + motivo, datos: { anula: ref, motivo } });
  await agregar("vinculos", { de: id, relacion: "anula", a_hecho: ref, autor: yo, creado: ahora() }); return { id }; }
export async function nota(org, ref, texto) { const yo = await responsable(); const d = (await todos("hechos")).find((h) => h.id === ref); const id = uid("not");
  await agregar("hechos", { id, org_id: d.org_id, lugar_id: d.lugar_id, ciclo_id: null, tipo: "nota", etapa: null, naturaleza: "original", hecho_en: ahora(), autor: yo, origen: "persona", texto, datos: { sobre: ref } });
  await agregar("vinculos", { de: id, relacion: "se_basa_en", a_hecho: ref, autor: yo, creado: ahora() }); return { id }; }
/* Punto fijo: id permanente (pt_<uuid>), etiqueta física (código), referencia física opcional; GPS y precisión van en el hecho «alta_punto» (complementario). */
export async function crearPunto(org, p) {
  const yo = await responsable(); const L = await todos("lugares");
  if (L.some((l) => l.nivel === "punto" && l.padre === p.sector && l.codigo.toUpperCase() === String(p.codigo).toUpperCase())) throw new Error("Ya existe la etiqueta " + p.codigo + " en este sector");
  const id = uid("pt");
  await agregar("lugares", { id, org_id: org, padre: p.sector, nivel: "punto", codigo: p.codigo, nombre: p.ref || null, nave: null, linea: null, poste: null, lat: p.lat ?? null, lon: p.lon ?? null });
  await agregar("hechos", { id: uid("alt"), org_id: org, lugar_id: id, ciclo_id: null, tipo: "observacion", etapa: "observado", naturaleza: "original", hecho_en: ahora(), autor: yo, origen: "persona",
    texto: "Alta del punto " + p.codigo + (p.ref ? " · " + p.ref : "") + (p.nota ? " · " + p.nota : ""),
    datos: { evento: "alta_punto", etiqueta: p.codigo, referencia_fisica: p.ref || null, lat: p.lat ?? null, lon: p.lon ?? null, precision_m: p.precision_m ?? null, gps: p.lat != null ? "complementario" : "sin GPS", nota: p.nota || null } });
  return { id };
}
/* Riego anotado por el asesor (registro de lo hecho, con quién lo informó) */
export async function guardarRiego(org, sector, informado_por, cuando) { const yo = await responsable(); const id = uid("rie");
  await agregar("hechos", { id, org_id: org, lugar_id: sector, ciclo_id: null, tipo: "riego", etapa: "ejecutado", naturaleza: "original", hecho_en: cuando || ahora(), autor: yo, origen: "persona",
    texto: "Riego informado por " + informado_por, datos: { informado_por, anotado_en: ahora(), fuente: "anotado por el asesor en terreno" } });
  return { id, ts: cuando || ahora() }; }

/* ---- estado, persistencia y respaldo ---- */
export async function persistente() { try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false; } catch (e) { return false; } }
export async function estado() { const n = (await todos("hechos")).length; const r = await meta("ultimo_respaldo");
  return { conectado: false, local: true, registros: n, sinRespaldo: Math.max(0, n - (r?.hechos || 0)), ultimoRespaldo: r?.en || null, porSubir: 0, rechazos: [] }; }
export async function paquete(version) {
  const [lugares, recursos, hechos, vinculos] = await Promise.all(["lugares", "recursos", "hechos", "vinculos"].map(todos));
  const limpio = (a) => a.map(({ clave, ...r }) => r).sort((a, b) => (canon(a) < canon(b) ? -1 : 1));
  const cuerpo = { lugares: limpio(lugares), recursos: limpio(recursos), hechos: limpio(hechos), vinculos: limpio(vinculos) };
  const f = await meta("ficha");
  return { formato: "fitopulso_ng_paquete_v1", creado_en: ahora(), origen: { app: version, modo: "terreno sin base (transitorio, NG-FP-7)", responsable: await responsable() },
    ficha: { empresa: f?.empresa, predio: f?.predio, fuente: f?.fuente, sha256: f?.sha256 },
    resumen: { lugares: lugares.length, recursos: recursos.length, hechos: hechos.length, vinculos: vinculos.length },
    ...cuerpo, sha256_contenido: await sha256(canon(cuerpo)) };
}
export async function marcarRespaldo(p) { await setMeta("ultimo_respaldo", { en: p.creado_en, hechos: p.resumen.hechos, sha256: p.sha256_contenido }); avisar(); }
/* Verificación: el archivo está íntegro (cada registro y el conjunto) y contiene, idénticos, todos los registros del teléfono */
export async function verificar(txt) {
  const p = JSON.parse(txt); const malos = [];
  if (p.formato !== "fitopulso_ng_paquete_v1") throw new Error("No es un respaldo de FitoPocket");
  for (const k of ["lugares", "recursos", "hechos", "vinculos"]) for (const r of p[k]) if (r.sha256 !== (await sha256(canon(sinSha(r))))) malos.push(k + ":" + (r.id || r.de));
  const cuerpo = { lugares: p.lugares, recursos: p.recursos, hechos: p.hechos, vinculos: p.vinculos }; const okTodo = p.sha256_contenido === (await sha256(canon(cuerpo)));
  let faltan = 0, distintos = 0; for (const k of ["lugares", "recursos", "hechos", "vinculos"]) { const enArchivo = new Map(p[k].map((r) => [r.sha256, r]));
    for (const r of await todos(k)) { if (!enArchivo.has(r.sha256)) { const mismo = p[k].find((x) => (x.id || x.de + x.relacion) === (r.id || r.de + r.relacion)); if (mismo) distintos++; else faltan++; } } }
  const n = p.lugares.length + p.recursos.length + p.hechos.length + p.vinculos.length;
  return { ok: !malos.length && okTodo && !distintos, integro: !malos.length && okTodo, registros: n, alterados: malos, faltanDelTelefono: faltan, distintos, creado_en: p.creado_en };
}
/* Recuperar en otro teléfono (o tras borrar datos): agrega lo que falta; si un id existe con otro contenido, se detiene sin tocar nada */
export async function restaurar(txt) {
  const v = await verificar(txt); if (!v.integro) throw new Error("El respaldo no está íntegro: no se restaura"); if (v.distintos) throw new Error("Hay registros con el mismo id y distinto contenido: no se restaura");
  const p = JSON.parse(txt); let n = 0;
  for (const k of ["lugares", "recursos", "hechos", "vinculos"]) { const ya = new Set((await todos(k)).map((r) => r.sha256));
    for (const r of p[k]) if (!ya.has(r.sha256)) { const s = { ...r }; if (k === "vinculos") s.clave = [s.de, s.relacion, s.a_hecho || "", s.a_recurso || "", s.a_fuente || "", s.a_caso || ""].join("|");
      await tx([k], "readwrite", (t) => { t.objectStore(k).add(s); }); n++; } }
  if (!(await meta("ficha")) && p.ficha?.predio) await setMeta("ficha", { ...p.ficha, sectores: p.lugares.filter((l) => l.nivel === "sector").map((l) => ({ id: l.id, codigo: l.codigo, nombre: l.nombre })) });
  if (!(await meta("responsable")) && p.origen?.responsable) await setMeta("responsable", p.origen.responsable);
  avisar(); return n;
}
