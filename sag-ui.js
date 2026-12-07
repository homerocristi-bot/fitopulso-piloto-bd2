/* FitoPulso · NG-SAG-1 · pantalla del flujo SAG en el piloto.
   Visita dictada → propuesta (reglas; IA real pendiente de autorización) → receta aprobada por el asesor → aplicación registrada por el aplicador → libro SAG.
   Cada paso es una capa nueva (append-only) en «revisiones» del registro de la visita, con «tipo» y huella SHA-256. El original no se toca. */
(function () {
"use strict";
const $ = (id) => document.getElementById(id);
const fp = () => window.__fp; const S = window.FPSag, C = window.FPSagCatalogo;
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const U = (uso) => C.find((u) => u.uso === uso);
const shaTxt = async (t) => fp().sha(new TextEncoder().encode(t));
const fechaL = (iso) => new Date(iso).toLocaleString("es-CL", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const diaL = (iso) => new Date(iso).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
const local = (d) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 16); }; // para <input type=datetime-local>
const unidadBase = (u) => u.dosis.unidad + "/" + (u.dosis.base === "superficie" ? u.dosis.ref : u.dosis.ref + " de agua");
const capas = (r, tipo) => (r.revisiones || []).filter((v) => v.tipo === tipo);
const ultima = (r, tipo) => { const c = capas(r, tipo); return c[c.length - 1] || null; };
const lugarDe = (r) => r.predio.nombre.replace(" (sintético)", "") + " · " + r.sector.n;
const variedadDe = (r) => { const p = String(r.sector.d || "").split("·").map((x) => x.trim()); const v = (p[1] || "tomate").replace(/^tomate\s*/i, ""); return "Tomate" + (v ? " " + v : ""); };
const sectorDe = (r) => (fp().PREDIOS.find((p) => p.id === r.predio.id)?.sectores || []).find((s) => s.n === r.sector.n) || r.sector;
const getAj = (k, d) => fp().getAj(k, d), setAj = (k, v) => fp().setAj(k, v);

/* aplicaciones ya ejecutadas (para rotar modos de acción y para el libro) */
async function entradasLibro() {
  const out = [];
  for (const r of await fp().allRegs()) for (const ej of capas(r, "aplicacion_ejecutada")) {
    const receta = capas(r, "recomendacion_aprobada").find((x) => x.sha256 === ej.receta_sha256);
    if (receta) out.push({ r, ej, receta, lugar: lugarDe(r), variedad: variedadDe(r) });
  }
  return out;
}
const historialMoa = (ents) => ents.map(({ r, ej }) => ({ predio_id: r.predio.id, sector: r.sector.n, termino: ej.termino, moa: [...new Set(ej.items.flatMap((i) => S.moaDe(U(i.uso) || {})))] }));

function etapa(r) {
  const ap = ultima(r, "recomendacion_aprobada");
  if (ap && capas(r, "aplicacion_ejecutada").some((e) => e.receta_sha256 === ap.sha256)) return [3, "Aplicada · en el libro SAG", "st2"];
  if (ap) return [2, "Receta aprobada · falta registrar la aplicación", "st1"];
  if (ultima(r, "propuesta_aplicacion")) return [1, "Propuesta guardada · falta tu aprobación", "st0"];
  return [0, "Propuesta lista para revisar", "st0"];
}

/* ================= lista ================= */
let firmaLista = "";
async function pintar(forzar) {
  const regs = (await fp().allRegs()).sort((a, b) => b.creado.localeCompare(a.creado));
  const f = regs.map((r) => r.id + ":" + r.rev).join("|"); if (!forzar && f === firmaLista) return; firmaLista = f;
  const visitas = regs.filter((r) => capas(r, "propuesta_aplicacion").length || S.detectarPlagas(fp().textoRegistro(r)).length);
  $("sagLista").innerHTML = !visitas.length ? '<p class="note">Ninguna visita menciona todavía una plaga o enfermedad. Dicta, por ejemplo: «Sector 1, harta polilla del tomate en hojas nuevas».</p>' : visitas.map((r) => {
    const [n, t, c] = etapa(r); const pl = S.detectarPlagas(fp().textoRegistro(r)).map((p) => p.n);
    const btn = n === 0 || n === 1 ? ["revisar", "Revisar y aprobar receta"] : n === 2 ? ["aplicar", "Registrar aplicación (aplicador)"] : ["ver", "Ver receta y registro"];
    return `<article class="rec"><h3><span>${esc(lugarDe(r))}</span><span class="st ${c}">${n}/3 · ${esc(t)}</span></h3>
      <div class="note">Visita ${fechaL(r.creado)} · ${esc(pl.join(", ") || "propuesta guardada")}</div>
      <div class="q">${esc(fp().textoRegistro(r).slice(0, 160))}</div>
      <div class="row"><button class="b${n < 3 ? " p" : ""}" data-sag="${btn[0]}" data-id="${r.id}">${btn[1]}</button></div></article>`;
  }).join("");
  await pintarLibro();
}

/* ================= paso 1–2: propuesta y aprobación del asesor ================= */
async function revisar(id) {
  let r = await fp().getReg(id);
  const ents = await entradasLibro();
  let prop = ultima(r, "propuesta_aplicacion");
  if (!prop) { // la propuesta se guarda tal cual salió, antes de que el asesor la cambie
    prop = S.proponer({ texto: fp().textoRegistro(r), predio: r.predio, sector: sectorDe(r), catalogo: C, aplicaciones: historialMoa(ents) });
    prop.resumen = prop.items.map((i) => U(i.uso).prod + " " + i.dosis + " " + unidadBase(U(i.uso)) + " para " + i.plaga_n).join(" · ") || "sin producto en la biblioteca";
    prop.sha256 = await shaTxt(S.canon(prop));
    r = await fp().agregarCapa(id, "revisiones", prop);
  }
  const sec = sectorDe(r); const ha = S.superficieHa(sec.d);
  const its = prop.items.map((i) => ({ ...i }));
  const asesor = await getAj("sag-asesor", "");
  const dlg = $("dlgSag");
  const opciones = (it) => { const us = S.usosPara(C, it.plaga, sec.d); return us.map((u) => `<option value="${esc(u.uso)}"${u.uso === it.uso ? " selected" : ""}>${esc(u.prod)} · SAG ${esc(u.sag)} · ${esc(u.moa.join("+"))}${u.uso === prop.items.find((p) => p.plaga === it.plaga)?.uso ? " (propuesto)" : ""}</option>`).join(""); };
  $("dlgSagIn").innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h2>Receta · ${esc(lugarDe(r))}</h2><button class="b" id="sgCerrar">Cerrar</button></div>
    <div class="note">Visita ${fechaL(r.creado)} · ${esc(sec.d || "")}</div>
    <div class="orig">${esc(fp().textoRegistro(r))}</div>
    <div class="capa"><span class="note">Propuesta (${esc(prop.motor)}):</span> ${esc(prop.resumen)}</div>
    ${prop.sin_opcion.length ? `<div class="warn">Sin producto en la biblioteca para: ${esc(prop.sin_opcion.join(", "))}. Decide fuera de la app.</div>` : ""}
    <div id="sgItems" style="display:flex;flex-direction:column;gap:10px"></div>
    <label for="sgMoj">Mojamiento (litros de agua por hectárea)</label><input type="number" id="sgMoj" inputmode="decimal" value="${prop.mojamiento_Lha}">
    <div id="sgLim" class="note"></div><div id="sgVal"></div>
    <label for="sgAsesor">Asesor que aprueba</label><input type="text" id="sgAsesor" value="${esc(asesor)}" placeholder="Nombre del asesor">
    <div class="row"><button class="b p" id="sgAprobar">Aprobar receta</button></div>
    <div id="sgMsg" class="note" role="status"></div>`;
  const pintarItems = () => {
    $("sgItems").innerHTML = its.map((it, k) => { const u = U(it.uso); const q = S.cantidades(u, Number(it.dosis), Number($("sgMoj")?.value || prop.mojamiento_Lha), ha);
      return `<div class="item" data-k="${k}"><div class="labor">${esc(it.plaga_n)}${it.frase ? ` <span class="note">«${esc(it.frase)}»</span>` : ""}</div>
        <select data-f="uso" aria-label="Producto ${k + 1}">${opciones(it)}</select>
        <div class="note">${esc(u.ia.join(" + "))} · ${esc(u.moa.join(" + "))} · etiqueta: <b>${esc(S.rangoTxt(u))}</b> · carencia <b>${u.carencia_d ?? "no aplica"}${u.carencia_d != null ? " d" : ""}</b> · reingreso <b>${u.reingreso_h != null ? u.reingreso_h + " h" : "no está en la biblioteca"}</b></div>
        <label>Dosis (${esc(unidadBase(u))})<input type="number" data-f="dosis" inputmode="decimal" step="any" value="${esc(it.dosis)}"></label>
        ${u.reingreso_h == null ? `<label>Reingreso según la etiqueta (horas)<input type="number" data-f="rein" inputmode="numeric" value="${esc(it.reingreso_h_asesor ?? "")}" placeholder="léelo en la etiqueta"></label>` : ""}
        <div class="note">${q.total != null ? `Para el sector (${ha} ha): <b>${q.total} ${esc(u.dosis.unidad)}</b> en ${q.caldo_L} L de caldo` : ""}${q.por_100L != null && u.dosis.base === "superficie" ? ` · equivale a ${q.por_100L} ${esc(u.dosis.unidad)}/100 L` : ""}</div>
        ${it.motivo ? `<div class="note">Por qué: ${esc(it.motivo.join("; "))}</div>` : ""}
        <details class="more"><summary>Etiqueta y restricciones</summary><div class="note">${esc(u.fuente.etiqueta)} · ${esc(u.fuente.seccion)} · huella ${esc((u.fuente.sha256 || "").slice(0, 12))}… · registro vence ${esc(u.vence || "s/d")}</div>${u.restricciones.map((x) => `<div class="note">• ${esc(x)}</div>`).join("")}</details>
        <label class="chk"><input type="checkbox" data-f="quitar"${it.quitar ? " checked" : ""}> quitar de la receta</label></div>`; }).join("");
  };
  const receta = () => ({ items: its.filter((i) => !i.quitar).map((i) => ({ plaga: i.plaga, plaga_n: i.plaga_n, uso: i.uso, sag: U(i.uso).sag, prod: U(i.uso).prod, dosis: Number(i.dosis), ...(U(i.uso).reingreso_h == null ? { reingreso_h_asesor: i.reingreso_h_asesor === "" || i.reingreso_h_asesor == null ? null : Number(i.reingreso_h_asesor) } : {}) })), mojamiento_Lha: Number($("sgMoj").value), superficie_ha: ha });
  const validar = () => {
    const rc = receta(); const v = S.validarReceta(rc, C, new Date().toISOString());
    if (!$("sgAsesor").value.trim()) v.bloqueos.push("Escribe el nombre del asesor que aprueba.");
    const lim = rc.items.length ? S.limitesMezcla(rc.items, C) : null;
    $("sgLim").innerHTML = lim && v.bloqueos.length === 0 ? `Mezcla: carencia <b>${lim.carencia_d} ${lim.carencia_d === 1 ? "día" : "días"}</b> (${esc(lim.carencia_prod)}) · reingreso <b>${lim.reingreso_h} horas</b> (${esc(lim.reingreso_prod)}, ${esc(lim.reingreso_fuente)})` : "";
    $("sgVal").innerHTML = v.bloqueos.map((b) => `<div class="err">✗ ${esc(b)}</div>`).join("") + v.avisos.map((a) => `<div class="warn">${esc(a)}</div>`).join("");
    $("sgAprobar").disabled = v.bloqueos.length > 0; return { rc, v, lim };
  };
  $("dlgSagIn").oninput = $("dlgSagIn").onchange = (e) => {
    const el = e.target.closest("[data-f]"); const box = e.target.closest("[data-k]");
    if (el && box) { const it = its[+box.dataset.k]; const f = el.dataset.f;
      if (f === "uso" && e.type === "change") { it.uso = el.value; const u = U(it.uso); it.dosis = u.dosis.min; it.reingreso_h_asesor = undefined; it.motivo = ["cambiado por el asesor"]; pintarItems(); }
      else if (f === "dosis") it.dosis = el.value; else if (f === "rein") it.reingreso_h_asesor = el.value; else if (f === "quitar") it.quitar = el.checked; }
    if (e.target.id === "sgMoj" && e.type === "change") pintarItems();
    validar();
  };
  pintarItems(); validar();
  $("sgCerrar").onclick = () => { dlg.close(); pintar(true); };
  $("sgAprobar").onclick = async () => {
    const { rc, v, lim } = validar(); if (!v.ok || !rc.items.length) return;
    await setAj("sag-asesor", $("sgAsesor").value.trim());
    const autor = "asesor: " + $("sgAsesor").value.trim();
    const cap = { tipo: "recomendacion_aprobada", creado: new Date().toISOString(), autor, propuesta_sha256: prop.sha256, ...rc, limites: lim, avisos_aceptados: v.avisos, lugar: lugarDe(r) };
    cap.resumen = rc.items.map((i) => i.prod + " " + i.dosis + " " + unidadBase(U(i.uso))).join(" + ") + ` · mojamiento ${rc.mojamiento_Lha} L/ha · carencia ${lim.carencia_d} d · reingreso ${lim.reingreso_h} h · ${autor}`;
    cap.sha256 = await shaTxt(S.canon(cap));
    await fp().agregarCapa(r.id, "revisiones", cap);
    const txt = S.textoCampo({ ...rc, autor: $("sgAsesor").value.trim() }, lugarDe(r), C, lim);
    $("sgMsg").innerHTML = `<span class="ok">Receta aprobada y guardada en el teléfono (huella ${cap.sha256.slice(0, 12)}…).</span> Siguiente paso: el aplicador la registra al aplicar.<pre class="mono out" style="white-space:pre-wrap">${esc(txt)}</pre><button class="b" id="sgCopiar">Copiar para WhatsApp</button>`;
    $("sgAprobar").disabled = true; $("sgCopiar").onclick = () => navigator.clipboard?.writeText(txt).then(() => { $("sgCopiar").textContent = "¡Copiado!"; }).catch(() => {});
    fp().autoSync?.(); pintar(true);
  };
  dlg.showModal();
}

/* ================= paso 3: registro del aplicador ================= */
async function aplicar(id) {
  const r = await fp().getReg(id); const rec = ultima(r, "recomendacion_aprobada"); if (!rec) return;
  const ahora = new Date(); const ini = new Date(ahora.getTime() - 60 * 60000);
  const ap = await getAj("sag-aplicador", { nombre: "", credencial: "", equipo: "Bomba de espalda", equipo_id: "", calibrado: "" });
  const dlg = $("dlgSag");
  $("dlgSagIn").innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h2>Registrar aplicación · ${esc(lugarDe(r))}</h2><button class="b" id="sgCerrar">Cerrar</button></div>
    <div class="capa"><b>Receta aprobada</b> (${esc(rec.autor)}, ${fechaL(rec.creado)})<br>${rec.items.map((i) => { const u = U(i.uso); const q = S.cantidades(u, i.dosis, rec.mojamiento_Lha, rec.superficie_ha); return `• <b>${esc(u.prod)}</b> (SAG ${esc(u.sag)}): ${i.dosis} ${esc(unidadBase(u))}${q.total != null ? ` → <b>${q.total} ${esc(u.dosis.unidad)}</b> para el sector` : ""}`; }).join("<br>")}<br>Mojamiento ${rec.mojamiento_Lha} L/ha${rec.superficie_ha ? ` · caldo total ${rec.mojamiento_Lha * rec.superficie_ha} L` : ""} · carencia ${rec.limites.carencia_d} d · reingreso ${rec.limites.reingreso_h} h</div>
    <label for="eNom">Nombre del aplicador</label><input type="text" id="eNom" value="${esc(ap.nombre)}">
    <label for="eCred">N° de credencial SAG del aplicador (si tiene)</label><input type="text" id="eCred" value="${esc(ap.credencial)}">
    <label for="eEq">Equipo</label><select id="eEq">${["Bomba de espalda", "Carro con pistola", "Pulverizador con barra", "Nebulizadora", "Otro"].map((x) => `<option${x === ap.equipo ? " selected" : ""}>${x}</option>`).join("")}</select>
    <label for="eEqId">Identificación del equipo</label><input type="text" id="eEqId" value="${esc(ap.equipo_id)}" placeholder="ej. bomba 2">
    <label for="eCal">Fecha de la última calibración</label><input type="date" id="eCal" value="${esc(ap.calibrado)}">
    <label for="eIni">Inicio</label><input type="datetime-local" id="eIni" value="${local(ini)}">
    <label for="eFin">Término</label><input type="datetime-local" id="eFin" value="${local(ahora)}">
    <label for="eMoj">Mojamiento aplicado (L/ha)</label><input type="number" id="eMoj" inputmode="decimal" value="${rec.mojamiento_Lha}">
    <label for="eVto">Viento (km/h, aproximado)</label><input type="number" id="eVto" inputmode="decimal" placeholder="ej. 5">
    <div id="eItems">${rec.items.map((i, k) => { const u = U(i.uso); return `<div class="item" data-k="${k}"><b>${esc(u.prod)} · SAG ${esc(u.sag)}</b>
      <label>N° de lote del envase<input type="text" data-f="lote" placeholder="está impreso en el envase"></label>
      <label>Dosis aplicada (${esc(unidadBase(u))})<input type="number" data-f="dosis" inputmode="decimal" step="any" value="${i.dosis}"></label></div>`; }).join("")}</div>
    <label for="eObs">Observaciones</label><input type="text" id="eObs" placeholder="opcional">
    <div id="eVal"></div>
    <div class="row"><button class="b p" id="eGuardar">Guardar en el libro</button></div>
    <div id="eMsg" class="note" role="status"></div>`;
  const leer = () => ({ aplicador: { nombre: $("eNom").value.trim(), credencial: $("eCred").value.trim() || null }, equipo: { tipo: $("eEq").value, id: $("eEqId").value.trim() || null, calibrado: $("eCal").value || null },
    inicio: $("eIni").value ? new Date($("eIni").value).toISOString() : "", termino: $("eFin").value ? new Date($("eFin").value).toISOString() : "",
    mojamiento_Lha: Number($("eMoj").value), viento_kmh: $("eVto").value === "" ? null : Number($("eVto").value), observaciones: $("eObs").value.trim() || null,
    items: [...$("eItems").querySelectorAll("[data-k]")].map((el) => { const ri = rec.items[+el.dataset.k]; return { uso: ri.uso, sag: ri.sag, prod: ri.prod, lote: el.querySelector("[data-f=lote]").value.trim(), dosis: Number(el.querySelector("[data-f=dosis]").value), ...(ri.reingreso_h_asesor != null ? { reingreso_h_asesor: ri.reingreso_h_asesor } : {}) }; }) });
  const validar = () => { const ej = leer(); const v = S.validarEjecucion(ej, rec, C); $("eVal").innerHTML = v.bloqueos.map((b) => `<div class="err">✗ ${esc(b)}</div>`).join("") + v.avisos.map((a) => `<div class="warn">${esc(a)}</div>`).join(""); $("eGuardar").disabled = !v.ok; return { ej, v }; };
  $("dlgSagIn").oninput = $("dlgSagIn").onchange = validar; validar();
  $("sgCerrar").onclick = () => { dlg.close(); pintar(true); };
  $("eGuardar").onclick = async () => {
    const { ej, v } = validar(); if (!v.ok) return;
    $("eGuardar").disabled = true;
    await setAj("sag-aplicador", { nombre: ej.aplicador.nombre, credencial: ej.aplicador.credencial || "", equipo: ej.equipo.tipo, equipo_id: ej.equipo.id || "", calibrado: ej.equipo.calibrado || "" });
    const lim = S.limitesMezcla(ej.items, C);
    const cap = { tipo: "aplicacion_ejecutada", creado: new Date().toISOString(), autor: "aplicador: " + ej.aplicador.nombre, receta_sha256: rec.sha256, ...ej, avisos_aceptados: v.avisos, calculos: { ...lim, ...S.fechasDesde(ej.termino, lim) } };
    cap.resumen = ej.items.map((i) => `${i.prod} lote ${i.lote} ${i.dosis} ${unidadBase(U(i.uso))}`).join(" + ") + ` · ${ej.mojamiento_Lha} L/ha · ${ej.aplicador.nombre} · reingreso desde ${fechaL(cap.calculos.reingreso_desde)} · cosecha desde ${diaL(cap.calculos.cosecha_desde_dia)}`;
    cap.sha256 = await shaTxt(S.canon(cap));
    await fp().agregarCapa(r.id, "revisiones", cap);
    $("eMsg").innerHTML = `<div class="okbox"><b>Guardado en el libro de aplicaciones.</b><br>Se puede volver a entrar al sector desde: <b>${fechaL(cap.calculos.reingreso_desde)}</b> (${lim.reingreso_h} h, ${esc(lim.reingreso_prod)}).<br>Se puede cosechar desde el: <b>${diaL(cap.calculos.cosecha_desde_dia)}</b> (${lim.carencia_d} ${lim.carencia_d === 1 ? "día" : "días"}, ${esc(lim.carencia_prod)}).</div>`;
    fp().autoSync?.(); pintar(true);
  };
  dlg.showModal();
}

async function ver(id) {
  const r = await fp().getReg(id); const rec = ultima(r, "recomendacion_aprobada"); const ej = capas(r, "aplicacion_ejecutada").filter((e) => e.receta_sha256 === rec?.sha256).pop();
  $("dlgSagIn").innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h2>${esc(lugarDe(r))}</h2><button class="b" id="sgCerrar">Cerrar</button></div>
    ${(r.revisiones || []).filter((v) => v.tipo).map((v) => `<div class="capa"><span class="note">${esc({ propuesta_aplicacion: "1 · Propuesta", recomendacion_aprobada: "2 · Receta aprobada", aplicacion_ejecutada: "3 · Aplicación registrada" }[v.tipo])} · ${fechaL(v.creado)} · ${esc(v.autor || v.motor || "")} · huella ${esc((v.sha256 || "").slice(0, 12))}…</span><br>${esc(v.resumen || "")}</div>`).join("")}
    ${ej ? `<div class="okbox">Reingreso desde <b>${fechaL(ej.calculos.reingreso_desde)}</b> · cosecha desde <b>${diaL(ej.calculos.cosecha_desde_dia)}</b></div>` : ""}`;
  $("sgCerrar").onclick = () => $("dlgSag").close(); $("dlgSag").showModal();
}

/* ================= libro SAG ================= */
async function pintarLibro() {
  const ents = await entradasLibro();
  const ver = await Promise.all(ents.map(async ({ ej }) => (await shaTxt(S.canon(ej))) === ej.sha256));
  const filas = S.filasLibro(ents, C); const malos = ver.filter((x) => !x).length;
  // filasLibro ordena por término: la marca de huella va por fila según su registro
  const orden = [...ents.map((e, i) => ({ e, ok: ver[i] }))].sort((a, b) => a.e.ej.termino.localeCompare(b.e.ej.termino) || a.e.ej.creado.localeCompare(b.e.ej.creado));
  const okFila = orden.flatMap((o) => o.e.ej.items.map(() => o.ok));
  $("sagLibro").innerHTML = !filas.length ? '<p class="note">Aún no hay aplicaciones registradas.</p>' :
    `<p class="note">${filas.length} fila(s) · ${malos ? `<b class="err">${malos} registro(s) con huella que no coincide</b>` : '<span class="ok">todas las huellas coinciden</span>'}</p>
    <div style="overflow-x:auto"><table class="libro"><thead><tr>${S.COLUMNAS.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${filas.map((f, i) => `<tr>${f.map((x, j) => `<td>${esc(x)}${j === f.length - 1 ? (okFila[i] ? " ✓" : " ✗") : ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  return filas;
}
$("sagCsv").onclick = async () => {
  const filas = S.filasLibro(await entradasLibro(), C); if (!filas.length) return;
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([S.csv(filas)], { type: "text/csv;charset=utf-8" }));
  a.download = "libro-aplicaciones-SAG-sintetico-" + new Date().toISOString().slice(0, 10) + ".csv"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
};
$("sagImprimir").onclick = async () => {
  const filas = await pintarLibro(); if (!filas.length) return;
  $("sagPrint").innerHTML = `<h1>Registro de aplicaciones de plaguicidas</h1><p>Res. Ex. SAG N° 7.093/2025 · archivo digital · <b>DATOS SINTÉTICOS DE PRUEBA</b> · emitido ${new Date().toLocaleString("es-CL")}</p>` + $("sagLibro").querySelector("table").outerHTML;
  document.body.classList.add("imprimiendo"); setTimeout(() => { window.print(); document.body.classList.remove("imprimiendo"); }, 100);
};
$("sagLista").onclick = (e) => { const b = e.target.closest("[data-sag]"); if (!b) return; ({ revisar, aplicar, ver })[b.dataset.sag](b.dataset.id).catch((err) => alertar(err)); };
const alertar = (err) => { $("sagLibro").insertAdjacentHTML("beforebegin", `<div class="err">Error: ${esc(err.message || err)}</div>`); };

(async function arrancar() {
  for (let i = 0; i < 100; i++) { try { await fp().allRegs(); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
  pintar(true).catch(alertar); setInterval(() => { if (!$("dlgSag").open) pintar(false).catch(() => {}); }, 4000);
})();
window.__sag = { pintar, entradasLibro };
})();
