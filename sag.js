/* FitoPulso · NG-SAG-1 · lógica del flujo visita → propuesta → aprobación → aplicación → libro SAG.
   Sin interfaz: se usa en el teléfono (sag-ui.js) y en Node (pruebas/sag.cjs).
   Reglas que heredamos de FitoPulso Aplicaciones 2025:
   - ninguna IA ni regla es fuente regulatoria: dosis, carencia y reingreso salen de la biblioteca (etiqueta SAG con huella);
   - la ausencia de un dato no se convierte en cero: reingreso desconocido obliga a ingresarlo desde la etiqueta;
   - la fecha se guarda en ISO con zona; nunca se deduce de un texto de presentación.
   Norma: Res. Ex. SAG 7.093/2025 (D.O. 16-09-2025), registro de aplicaciones con 10 campos mínimos. */
(function (g) {
"use strict";

/* ---------- plagas y enfermedades que se reconocen en el dictado (vocabulario de tomate) ---------- */
const PLAGAS = [
  { id: "tuta", n: "Polilla del tomate (Tuta absoluta)", dicta: /\b(tuta|polilla(s)? del tomate|polilla)\b/i, etiqueta: /tuta|polilla del tomate/i },
  { id: "mosquita", n: "Mosquita blanca", dicta: /\b(mosquita(s)? blanca(s)?|mosca(s)? blanca(s)?|trialeurodes)\b/i, etiqueta: /mosquita(s)? blanca|mosca blanca|trialeurodes/i },
  { id: "oidio", n: "Oídio", dicta: /\b(o[ií]dio|ovidio|leveillula)\b/i, etiqueta: /o[ií]dio/i },
  { id: "botritis", n: "Botritis (pudrición gris)", dicta: /\b(botr[iy]t[iy]s|bot+itis|pudrici[oó]n gris)\b/i, etiqueta: /botr|pudrici[oó]n gris/i },
  { id: "alternaria", n: "Alternaria (tizón temprano)", dicta: /\b(alternari[ao]|alternariosis|tiz[oó]n temprano)\b/i, etiqueta: /alternari|tiz[oó]n temprano/i },
  { id: "tizon_tardio", n: "Tizón tardío", dicta: /\b(tiz[oó]n tard[ií]o|phytophthora|fit[oó]ftora)\b/i, etiqueta: /tiz[oó]n tard/i },
  { id: "pulgon", n: "Pulgones", dicta: /\b(pulg[oó]n(es)?|[aá]fidos?)\b/i, etiqueta: /pulg/i },
  { id: "aranita", n: "Arañita / ácaros", dicta: /\b(ara[nñ]ita(s)?|[aá]caros?( del bronceado)?)\b/i, etiqueta: /ara[nñ]ita|[aá]caro/i },
  { id: "minador", n: "Minador de hojas", dicta: /\b(minador(es)?|liriomyza)\b/i, etiqueta: /minador/i },
  { id: "fulvia", n: "Fulvia (Cladosporium)", dicta: /\b(fulvia|cladosporium)\b/i, etiqueta: /fulvia|cladosporium/i },
];
const ALTA = /\b(alta presi[oó]n|alta infestaci[oó]n|much[oa]s?|fuerte|harto|severo|grave)\b/i;
const NIEGA = /\b(no hay|no se ve|sin|no se observa|no veo)\s+$/i;

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* Detecta plagas en el texto; ignora menciones negadas («no hay oídio»). */
function detectarPlagas(texto) {
  const t = String(texto || ""); const out = [];
  for (const p of PLAGAS) {
    const re = new RegExp(p.dicta.source, "gi"); let m, ok = false, frase = "";
    while ((m = re.exec(t))) {
      const antes = t.slice(Math.max(0, m.index - 20), m.index);
      if (NIEGA.test(antes)) continue;
      ok = true; const ini = Math.max(0, t.lastIndexOf(".", m.index) + 1); const fin = t.indexOf(".", m.index); frase = t.slice(ini, fin < 0 ? undefined : fin).trim(); break;
    }
    if (ok) out.push({ id: p.id, n: p.n, frase, alta: ALTA.test(frase) });
  }
  return out;
}

/* superficie del sector desde su descripción sintética («Invernadero · tomate larga vida · 0,5 ha») */
function superficieHa(desc) { const m = String(desc || "").match(/([\d]+(?:[.,]\d+)?)\s*ha\b/i); return m ? Number(m[1].replace(",", ".")) : null; }
const esInvernadero = (desc) => /invernadero/i.test(String(desc || ""));

/* ¿Sirve este uso para la plaga y el ambiente del sector? */
function usosPara(catalogo, plagaId, descSector) {
  const p = PLAGAS.find((x) => x.id === plagaId); if (!p) return [];
  const inv = esInvernadero(descSector);
  let us = catalogo.filter((u) => p.etiqueta.test(u.problema) && (u.ambiente !== "invernadero" || inv));
  // un mismo producto con fila «de invernadero» y fila general: en invernadero vale la específica, al aire libre la general
  if (inv) us = us.filter((u) => u.ambiente === "invernadero" || !us.some((o) => o.sag === u.sag && o.ambiente === "invernadero"));
  return us;
}

const moaDe = (u) => (u.moa || []).filter((m) => !/NC|UN/.test(m));

/* Aplicaciones ya ejecutadas en el sector, de la más nueva a la más antigua (para rotar modos de acción). */
function historialSector(aplicaciones, predioId, sectorN) {
  return aplicaciones.filter((a) => a.predio_id === predioId && a.sector === sectorN).sort((a, b) => b.termino.localeCompare(a.termino));
}

/* Ordena candidatos: producto nombrado en el dictado > modo de acción distinto al último usado en el sector > reingreso conocido > menor carencia. */
function ordenar(us, texto, ultimosMoa) {
  const t = norm(texto);
  const nombrado = (u) => t.includes(norm(u.prod).split(/[\s,]/)[0]) ? 1 : 0;
  const repite = (u) => moaDe(u).some((m) => ultimosMoa.includes(m)) ? 1 : 0;
  return [...us].sort((a, b) => nombrado(b) - nombrado(a) || repite(a) - repite(b) || (b.reingreso_h != null) - (a.reingreso_h != null) || (a.carencia_d ?? 99) - (b.carencia_d ?? 99) || a.prod.localeCompare(b.prod));
}

/* Dosis propuesta: mínima de etiqueta, o máxima si el dictado indica presión alta. Nunca fuera del rango. */
function dosisPropuesta(u, alta) { const d = u.dosis; return alta && d.max != null ? d.max : d.min; }

/* Cantidades para el sector: producto total y equivalencias. Lo devuelto es cálculo, no dato regulatorio. */
function cantidades(u, dosis, mojamientoLha, ha) {
  const d = u.dosis; const caldo = mojamientoLha && ha ? mojamientoLha * ha : null; let total = null, porHa = null, por100 = null;
  if (d.base === "concentracion_caldo") { por100 = dosis; porHa = mojamientoLha ? dosis * mojamientoLha / 100 : null; total = caldo ? dosis * caldo / 100 : null; }
  else if (d.base === "superficie") { porHa = dosis; total = ha ? dosis * ha : null; por100 = mojamientoLha ? dosis * 100 / mojamientoLha : null; }
  const r = (x) => x == null ? null : Math.round(x * 1000) / 1000;
  return { caldo_L: r(caldo), total: r(total), por_ha: r(porHa), por_100L: r(por100), unidad: d.unidad };
}

/* Propuesta completa a partir del texto de la visita. motor indica quién la hizo: aquí reglas; la IA real requiere autorización. */
function proponer({ texto, predio, sector, catalogo, aplicaciones = [], mojamiento = 1000, ahora = new Date().toISOString() }) {
  const plagas = detectarPlagas(texto); const ha = superficieHa(sector.d);
  const hist = historialSector(aplicaciones, predio.id, sector.n); const ultimosMoa = hist.length ? hist[0].moa : [];
  const items = [], sinOpcion = [];
  for (const p of plagas) {
    const cands = ordenar(usosPara(catalogo, p.id, sector.d), texto, ultimosMoa);
    if (!cands.length) { sinOpcion.push(p.n); continue; }
    const u = cands[0]; const dosis = dosisPropuesta(u, p.alta);
    const motivo = [];
    if (norm(texto).includes(norm(u.prod).split(/[\s,]/)[0])) motivo.push("producto nombrado en el dictado");
    if (ultimosMoa.length) motivo.push(moaDe(u).some((m) => ultimosMoa.includes(m)) ? "ATENCIÓN: repite modo de acción de la última aplicación (no hay otra opción en la biblioteca)" : "rota modo de acción respecto de la última aplicación del sector (" + ultimosMoa.join(", ") + ")");
    motivo.push(p.alta ? "dosis máxima de etiqueta: el dictado indica presión alta" : "dosis mínima de etiqueta");
    items.push({ plaga: p.id, plaga_n: p.n, frase: p.frase, uso: u.uso, alternativas: cands.slice(1, 4).map((x) => x.uso), dosis, motivo });
  }
  return { tipo: "propuesta_aplicacion", motor: "reglas-sag v1 en el teléfono (IA real pendiente de autorización)", creado: ahora,
    plagas: plagas.map((p) => p.n), sin_opcion: sinOpcion, mojamiento_Lha: mojamiento, superficie_ha: ha, items };
}

/* ---------- validación de una receta (al aprobar) y de una ejecución (al registrar) ---------- */
const enRango = (u, v) => { const d = u.dosis; if (!(v > 0)) return false; return d.max == null ? Math.abs(v - d.min) < 1e-9 : v >= d.min - 1e-9 && v <= d.max + 1e-9; };
const rangoTxt = (u) => { const d = u.dosis; return (d.max == null ? d.min : d.min + "–" + d.max) + " " + d.unidad + (d.base === "superficie" ? "/" + d.ref : "/" + d.ref + " de agua"); };

const reinDe = (u, it) => u.reingreso_h != null ? u.reingreso_h : (it.reingreso_h_asesor === "" || it.reingreso_h_asesor == null ? NaN : Number(it.reingreso_h_asesor));
function validarReceta(rec, catalogo, hoyIso) {
  const bloqueos = [], avisos = [];
  if (!rec.items.length) bloqueos.push("La receta no tiene productos.");
  if (!(rec.mojamiento_Lha > 0)) bloqueos.push("Falta el mojamiento (L/ha).");
  for (const it of rec.items) {
    const u = catalogo.find((x) => x.uso === it.uso); if (!u) { bloqueos.push("Producto fuera de la biblioteca: " + it.uso); continue; }
    if (!enRango(u, it.dosis)) bloqueos.push(`${u.prod}: dosis ${it.dosis} fuera de etiqueta (${rangoTxt(u)}).`);
    if (u.vence && hoyIso && u.vence < hoyIso.slice(0, 10)) bloqueos.push(`${u.prod}: registro SAG ${u.sag} vencido el ${u.vence}.`);
    if (u.carencia_d == null && u.carencia_cond !== "no_aplica") bloqueos.push(`${u.prod}: la biblioteca no tiene carencia para este uso.`);
    const rh = reinDe(u, it);
    if (!(rh >= 0)) bloqueos.push(`${u.prod}: falta el reingreso. La biblioteca no lo tiene validado: escríbelo desde la etiqueta.`);
    else if (u.reingreso_h == null) avisos.push(`${u.prod}: reingreso ${rh} h escrito por el asesor desde la etiqueta (no validado en la biblioteca).`);
    if (u.dosis.limite_areal && u.dosis.base === "concentracion_caldo") { const porHa = it.dosis * rec.mojamiento_Lha / 100 / (/^(cc|ml|g)$/i.test(u.dosis.unidad) ? 1000 : 1); if (u.dosis.limite_areal.clase === "minimo" && porHa < u.dosis.limite_areal.valor - 1e-9) bloqueos.push(`${u.prod}: con ${rec.mojamiento_Lha} L/ha quedan ${porHa} ${u.dosis.limite_areal.unidad}/ha, bajo el mínimo de etiqueta (${u.dosis.limite_areal.valor}).`); }
    for (const r of u.restricciones || []) avisos.push(`${u.prod}: ${r}`);
  }
  const moas = rec.items.flatMap((it) => moaDe(catalogo.find((x) => x.uso === it.uso) || {}));
  const rep = moas.filter((m, i) => moas.indexOf(m) !== i); if (rep.length) avisos.push("Dos productos de la mezcla comparten modo de acción: " + [...new Set(rep)].join(", "));
  return { ok: !bloqueos.length, bloqueos, avisos };
}

/* Carencia y reingreso de la mezcla: manda el producto más restrictivo. */
function limitesMezcla(items, catalogo) {
  let car = null, carProd = "", rein = null, reinProd = "", reinFuente = "biblioteca";
  for (const it of items) {
    const u = catalogo.find((x) => x.uso === it.uso); if (!u) continue;
    const c = u.carencia_d ?? 0; if (car === null || c > car) { car = c; carProd = u.prod; }
    const rh = reinDe(u, it);
    if (rein === null || rh > rein) { rein = rh; reinProd = u.prod; reinFuente = u.reingreso_h != null ? "biblioteca" : "asesor desde etiqueta"; }
  }
  return { carencia_d: car, carencia_prod: carProd, reingreso_h: rein, reingreso_prod: reinProd, reingreso_fuente: reinFuente };
}

/* Fechas desde el término de la aplicación (ISO con zona). Cosecha: día de término + carencia (desde ese día, inclusive). */
function fechasDesde(terminoIso, lim) {
  const t = new Date(terminoIso); if (isNaN(t)) return null;
  const rein = new Date(t.getTime() + (lim.reingreso_h || 0) * 3600e3);
  const cos = new Date(t); cos.setDate(cos.getDate() + (lim.carencia_d || 0));
  return { reingreso_desde: rein.toISOString(), cosecha_desde_dia: cos.toISOString() };
}

function validarEjecucion(ej, receta, catalogo) {
  const bloqueos = [], avisos = [];
  if (!String(ej.aplicador?.nombre || "").trim()) bloqueos.push("Falta el nombre del aplicador.");
  if (!String(ej.equipo?.tipo || "").trim()) bloqueos.push("Falta el equipo de aplicación.");
  const i = new Date(ej.inicio), f = new Date(ej.termino);
  if (isNaN(i) || isNaN(f)) bloqueos.push("Falta la fecha y hora de inicio y término."); else if (f <= i) bloqueos.push("La hora de término debe ser posterior a la de inicio.");
  if (!(ej.mojamiento_Lha > 0)) bloqueos.push("Falta el mojamiento aplicado (L/ha).");
  for (const it of ej.items) {
    const u = catalogo.find((x) => x.uso === it.uso); if (!u) { bloqueos.push("Producto fuera de la biblioteca."); continue; }
    if (!String(it.lote || "").trim()) bloqueos.push(`${u.prod}: falta el N° de lote del envase.`);
    if (!enRango(u, it.dosis)) bloqueos.push(`${u.prod}: dosis aplicada ${it.dosis} fuera de etiqueta (${rangoTxt(u)}).`);
    const r = receta.items.find((x) => x.uso === it.uso); if (r && Math.abs(r.dosis - it.dosis) > 1e-9) avisos.push(`${u.prod}: dosis aplicada ${it.dosis} distinta de la aprobada (${r.dosis}).`);
  }
  if (receta.items.some((r) => !ej.items.find((x) => x.uso === r.uso))) avisos.push("No se aplicaron todos los productos de la receta.");
  if (ej.viento_kmh > 10) avisos.push(`Viento ${ej.viento_kmh} km/h: revise la etiqueta y el riesgo de deriva (Res. 7.093, aplicación con condiciones favorables).`);
  if (ej.equipo && !ej.equipo.calibrado) avisos.push("Equipo sin calibración registrada (Res. 7.093 exige mantener y calibrar).");
  return { ok: !bloqueos.length, bloqueos, avisos };
}

/* ---------- libro de aplicaciones: una fila por producto aplicado, con los 10 campos de la Res. 7.093 ---------- */
const COLUMNAS = ["Folio", "N° autorización SAG", "Nombre comercial", "N° lote", "Fecha", "Horario", "Cuartel o lugar", "Especie y variedad", "Dosis", "Mojamiento", "Aplicador", "Fecha y hora de reingreso",
  "Objetivo", "Carencia (días)", "Cosecha desde", "Equipo", "Viento (km/h)", "Receta aprobada por", "Huella del registro"];
const hhmm = (iso) => new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Santiago" });
const dia = (iso) => new Date(iso).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Santiago" });
function filasLibro(entradas, catalogo) {
  const ord = [...entradas].sort((a, b) => a.ej.termino.localeCompare(b.ej.termino) || a.ej.creado.localeCompare(b.ej.creado));
  const filas = []; let folio = 0;
  for (const { ej, receta, lugar, variedad } of ord) {
    folio++; let sub = 0;
    for (const it of ej.items) {
      const u = catalogo.find((x) => x.uso === it.uso) || {}; sub++;
      const ri = receta.items.find((x) => x.uso === it.uso) || {};
      filas.push([folio + (ej.items.length > 1 ? "-" + sub : ""), u.sag, u.prod, it.lote, dia(ej.inicio), hhmm(ej.inicio) + "–" + hhmm(ej.termino), lugar, variedad,
        it.dosis + " " + u.dosis.unidad + "/" + (u.dosis.base === "superficie" ? u.dosis.ref : u.dosis.ref + " agua"), ej.mojamiento_Lha + " L/ha", ej.aplicador.nombre,
        dia(ej.calculos.reingreso_desde) + " " + hhmm(ej.calculos.reingreso_desde), ri.plaga_n || "", ej.calculos.carencia_d, dia(ej.calculos.cosecha_desde_dia),
        [ej.equipo.tipo, ej.equipo.id].filter(Boolean).join(" "), ej.viento_kmh ?? "", receta.autor, (ej.sha256 || "").slice(0, 16)]);
    }
  }
  return filas;
}
const csvCelda = (v) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csv = (filas) => "﻿" + [COLUMNAS, ...filas].map((f) => f.map(csvCelda).join(";")).join("\r\n");

/* forma canónica para la huella: claves ordenadas */
function canon(x) { if (Array.isArray(x)) return "[" + x.map(canon).join(",") + "]"; if (x && typeof x === "object") return "{" + Object.keys(x).sort().filter((k) => x[k] !== undefined && k !== "sha256").map((k) => JSON.stringify(k) + ":" + canon(x[k])).join(",") + "}"; return JSON.stringify(x); }

/* texto para WhatsApp (paridad con el «formato campo» de v32) */
function textoCampo(rec, lugar, catalogo, lim) {
  const ls = rec.items.map((it) => { const u = catalogo.find((x) => x.uso === it.uso); const q = cantidades(u, it.dosis, rec.mojamiento_Lha, rec.superficie_ha);
    return `• ${u.prod} (SAG ${u.sag}): ${it.dosis} ${u.dosis.unidad}/${u.dosis.base === "superficie" ? u.dosis.ref : u.dosis.ref + " agua"}${q.total != null ? ` → ${q.total} ${u.dosis.unidad} para el sector` : ""}`; });
  return `FitoPulso · Receta aprobada\n${lugar}\nMojamiento ${rec.mojamiento_Lha} L/ha${rec.superficie_ha ? ` · caldo total ${rec.mojamiento_Lha * rec.superficie_ha} L` : ""}\n${ls.join("\n")}\nCarencia ${lim.carencia_d} d (${lim.carencia_prod}) · Reingreso ${lim.reingreso_h} h (${lim.reingreso_prod})\nAprobada por ${rec.autor}`;
}

const API = { PLAGAS, COLUMNAS, detectarPlagas, superficieHa, usosPara, proponer, cantidades, validarReceta, validarEjecucion, limitesMezcla, fechasDesde, filasLibro, csv, canon, enRango, rangoTxt, textoCampo, moaDe };
if (typeof module !== "undefined") module.exports = API; else g.FPSag = API;
})(typeof self !== "undefined" ? self : this);
