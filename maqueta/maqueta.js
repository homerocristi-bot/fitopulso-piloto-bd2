/* FitoPulso NG · maqueta del mapa funcional (datos sintéticos, sin servidor).
   Sirve para evaluar la visión completa por usuario. Solo el flujo de aplicaciones funciona de verdad (en el piloto).
   Estados: OPERATIVO (funciona con datos y sincronización), PROTOTIPO (existe una prueba que se puede abrir), FUTURO (solo maqueta). */
"use strict";
(() => {
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EST = { op: "OPERATIVO", pr: "PROTOTIPO", fu: "FUTURO" };
const est = (k) => `<span class="est ${k}">${EST[k]}</span>`;
const LINK = {
  sag: "../#secSag", captura: "../", medir: "../medir/",
  regue: "../medir/", memoria: "https://claude.ai/artifact/2TqpCwxebYCrrH76verZpv",
};
const abrir = (k, txt) => `<a class="b s" href="${LINK[k]}" target="_blank" rel="noopener">${txt} ↗</a>`;

/* ---------- datos sintéticos ---------- */
const PREDIOS = [
  { id: "tilos", n: "Agrícola Los Tilos", cliente: "Cliente A", sectores: [
    { id: "S1", esp: "Tomate", var: "larga vida", fen: "cuaja 4.º racimo", amb: "Invernadero", ha: 0.5, sem: "a", semTxt: "Reingreso hasta hoy 13:00 (Coragen)" },
    { id: "S2", esp: "Tomate", var: "cherry", fen: "cosecha", amb: "Invernadero", ha: 0.4, sem: "v", semTxt: "Libre" },
    { id: "S3", esp: "Tomate", var: "injertado", fen: "floración 2.º racimo", amb: "Invernadero", ha: 0.6, sem: "r", semTxt: "Carencia hasta el jueves 10 (Nemesis)" },
    { id: "S4", esp: "Tomate", var: "industrial", fen: "trasplante + 30 días", amb: "Aire libre", ha: 2.0, sem: "z", semTxt: "Riego en curso" }] },
  { id: "sanramon", n: "Parcela San Ramón", cliente: "Cliente B", sectores: [
    { id: "S1", esp: "Tomate", var: "consumo fresco", fen: "llenado de fruto", amb: "Aire libre", ha: 1.5, sem: "v", semTxt: "Libre" },
    { id: "S2", esp: "Pimiento", var: "California", fen: "floración", amb: "Invernadero", ha: 0.3, sem: "v", semTxt: "Libre" }] }];
const PERFILES = [
  { id: "asesor", ic: "🧑‍🌾", n: "Asesor en terreno", d: "Recorre, observa, mide y deja órdenes" },
  { id: "oficina", ic: "💻", n: "Asesor en el computador", d: "Historia, análisis, seguimiento, informes, libro SAG y honorarios" },
  { id: "aplicador", ic: "🧪", n: "Aplicador", d: "Recibe recetas, prepara, aplica y registra" },
  { id: "regador", ic: "💧", n: "Regador", d: "Avisa cada riego con un toque" },
  { id: "encargado", ic: "📋", n: "Encargado del campo", d: "Reparte tareas, controla avance y avisa problemas" },
  { id: "trabajador", ic: "👷", n: "Trabajador", d: "Ve sus tareas del día y avisos de seguridad" },
  { id: "productor", ic: "🏡", n: "Productor o propietario", d: "Estado de su campo, informes y su cuenta" },
  { id: "finanzas", ic: "💼", n: "Administración autorizada", d: "Honorarios, gastos, conciliación y cobranza" }];
const ORDENES = [
  { id: "O-101", tipo: "Aplicación fitosanitaria", ic: "🧪", est: "op", sect: "S1 + S3", para: "aplicador", etapa: 2, txt: "Polilla del tomate: Coragen 150 cc/ha + surfactante 0,05 % · boquilla cono hueco · 1.000 L/ha" },
  { id: "O-102", tipo: "Fertirriego", ic: "⚗️", est: "fu", sect: "S1", para: "regador", etapa: 1, txt: "Nitrato de potasio 3 kg por 1.000 m² en 2 riegos (Calculadora de fertilizantes)" },
  { id: "O-103", tipo: "Riego", ic: "💧", est: "pr", sect: "S4", para: "regador", etapa: 3, txt: "Regar 2 h: agua disponible 35 % a 20 cm (FitoPocket P2)" },
  { id: "O-104", tipo: "Labor", ic: "✂️", est: "fu", sect: "S1", para: "encargado", etapa: 3, txt: "Desbrote y bajar plantas, naves 1 a 4" },
  { id: "O-105", tipo: "Labor", ic: "🪢", est: "fu", sect: "S2", para: "encargado", etapa: 2, txt: "Envoltura (conducir en rafia), líneas 1 a 20" },
  { id: "O-106", tipo: "Toma de muestra", ic: "🧫", est: "fu", sect: "S1 · S4", para: "asesor", etapa: 2, txt: "Savia S1 (hojas recién maduras) · suelo S4 a 0–20 cm → laboratorio" },
  { id: "O-107", tipo: "Informe de visita", ic: "📄", est: "fu", sect: "Todo el predio", para: "productor", etapa: 1, txt: "Borrador armado con lo observado y las órdenes; lo revisas y lo envías" }];
const ETAPAS = ["Propuesta", "Aprobada", "En ejecución", "Ejecutada", "Evaluada"];

/* ---------- estado local (se guarda en el teléfono; la maqueta funciona sin señal) ---------- */
const K = "fp-maqueta-v1";
const st = Object.assign({ perfil: null, sinSenal: false, cola: 0, predio: "tilos", sector: "S1", capt: [], duda: null, hechos: {}, opcion: 0, permisos: { productorCuenta: true, encargadoCostos: false }, tab: 0, auto: { sugerencias: false, informe: false, recordatorios: true, ia: false }, verProp: false, lista: null, ficha: null }, JSON.parse(localStorage.getItem(K) || "{}"));
const guardar = () => localStorage.setItem(K, JSON.stringify(st));
const accion = (txt) => { if (st.sinSenal) st.cola++; guardar(); toast(txt + (st.sinSenal ? " · guardado en el teléfono, se enviará al volver la señal" : "")); };
let tt; const toast = (t) => { let d = $("toast"); if (!d) { d = document.createElement("div"); d.id = "toast"; d.style.cssText = "position:fixed;left:12px;right:12px;bottom:76px;background:#1d2a22;color:#fff;border-radius:10px;padding:10px 12px;font-size:14px;z-index:9"; document.body.appendChild(d); } d.textContent = t; d.hidden = false; clearTimeout(tt); tt = setTimeout(() => (d.hidden = true), 2600); };
const predio = () => PREDIOS.find((p) => p.id === st.predio);
const sector = () => predio().sectores.find((s) => s.id === st.sector) || predio().sectores[0];
const puedeEcon = () => st.perfil === "asesor" || st.perfil === "oficina" || st.perfil === "finanzas" || (st.perfil === "productor" && st.permisos.productorCuenta);

/* ---------- pantallas ---------- */
const leyenda = `<div class="leyenda">${est("op")} funciona de verdad ${est("pr")} prueba que se puede abrir ${est("fu")} solo maqueta</div>`;
const S = {};

S.elegir = () => `<h2>¿Quién eres?</h2><p class="note">Cada persona ve solo su trabajo. En la app real, la app lo sabe por tu usuario y tus permisos; aquí lo eliges para recorrer todas las vistas.</p>${leyenda}
  ${PERFILES.map((p) => `<button class="card b perfil" style="width:100%" data-perfil="${p.id}"><b>${p.ic}</b><span><strong>${esc(p.n)}</strong><br><span class="note">${esc(p.d)}</span></span></button>`).join("")}
  <p class="note">Maqueta para decidir el diseño. Nada de lo que toques aquí se guarda en el servidor.</p>`;

/* ===== ASESOR EN TERRENO ===== */
S.asesor_hoy = () => `<h2>Recorrido de hoy</h2><p class="note">Registrar primero: todo lo que observas, mides y decides queda guardado y relacionado, aunque no haya señal.</p>
  <button class="b p big" data-ir="asesor_recorrido">▶ Empezar recorrido</button>
  <h3>Visitas de hoy</h3>
  <div class="card"><div class="li"><span>🏡 <b>Agrícola Los Tilos</b><br><span class="note">4 sectores · última visita hace 7 días</span></span><span class="note">09:00</span></div>
  <div class="li"><span>🏡 <b>Parcela San Ramón</b><br><span class="note">2 sectores · análisis de suelo recibido ayer</span></span><span class="note">15:00</span></div></div>
  <h3>Te esperan</h3>
  <div class="card">
   <div class="li"><span>🧪 Receta O-101 en ejecución · aplicador avisó «Empecé» 08:10</span>${est("op")}</div>
   <div class="li"><span>🔁 Evaluar eficacia: polilla S3 (aplicada hace 7 días)</span>${est("fu")}</div>
   <div class="li"><span>🧫 Resultado de savia S1 llegó del laboratorio</span>${est("fu")}</div>
   <div class="li"><span>📄 Informe de la visita anterior sin enviar</span>${est("fu")}</div></div>`;

S.asesor_recorrido = () => { const p = predio(), s = sector();
  return `<h2>Recorrido · ${esc(p.n)}</h2>
  <div class="row">${p.sectores.map((x) => `<button class="b s${x.id === s.id ? " p" : ""}" data-sector="${x.id}">${x.id}</button>`).join("")}<select class="b s" id="selPredio">${PREDIOS.map((x) => `<option value="${x.id}"${x.id === p.id ? " selected" : ""}>${esc(x.n)}</option>`).join("")}</select></div>
  <div class="card" style="margin-top:8px"><b>${s.id} · ${esc(s.esp)} ${esc(s.var)}</b> · ${esc(s.amb)} · ${String(s.ha).replace(".", ",")} ha<br><span class="chip">${esc(s.fen)}</span><span class="chip"><span class="sem ${s.sem}"></span>${esc(s.semTxt)}</span>
   <div class="note" style="margin-top:6px">Última aplicación: Coragen (IRAC 28) hace 7 días · último riego hace 20 h · savia K bajo hace 14 días</div></div>
  <div class="grid3">
   <button class="tile" data-cap="dictado">🎙<br>Dictar ${est("op")}</button>
   <button class="tile" data-cap="foto">📷<br>Foto ${est("op")}</button>
   <button class="tile" data-cap="medir">📟<br>Medir FitoPocket ${est("pr")}</button>
   <button class="tile" data-cap="sanidad">🔍<br>Evaluación sanitaria ${est("fu")}</button>
   <button class="tile" data-cap="muestra">🧫<br>Muestra para análisis ${est("fu")}</button>
   <button class="tile" data-cap="labor">✂️<br>Labor observada ${est("fu")}</button></div>
  ${st.duda ? `<div class="warn"><b>¿Hay oídio en ${esc(s.id)}?</b><br>Dijiste «ausencia de oídio». No quiero adivinar.<div class="row" style="margin-top:6px"><button class="b s" data-duda="si">Sí hay</button><button class="b s p" data-duda="no">No hay</button></div></div>` : ""}
  <h3>Lo registrado en este recorrido</h3>
  <div class="card">${st.capt.length ? st.capt.map((c) => `<div class="li"><span>${c.ic} <b>${esc(c.s)}</b> · ${esc(c.t)}${c.ent ? `<br><span class="note">Entendí: ${esc(c.ent)}</span>` : ""}</span><span class="note">${esc(c.h)}</span></div>`).join("") : '<p class="note">Toca Dictar, Foto o Medir. Todo queda en el teléfono aunque no haya señal.</p>'}</div>
  <button class="b p big" data-ir="asesor_fin">✔ Terminar recorrido</button>`; };

S.asesor_fin = () => `<h2>Terminar recorrido · ${esc(predio().n)}</h2>
  <p class="note">Primero, lo registrado hoy y los antecedentes. Tú decides; las sugerencias automáticas son opcionales.</p>
  <div class="card"><b>Resumen por sector</b>
   <div class="li"><span>S1 · polilla del tomate en hojas nuevas, presión alta · agua disponible 62 % · desbrote atrasado</span></div>
   <div class="li"><span>S2 · cosecha normal · plantas pasadas de la rafia</span></div>
   <div class="li"><span>S3 · polilla en focos · sin oídio (confirmado por ti)</span></div>
   <div class="li"><span>S4 · agua disponible 35 % a 20 cm (bajo umbral) · 30 días de trasplante</span></div></div>
  <h3>Aplicación fitosanitaria · S1 + S3 ${est("op")}</h3>
  <div class="card"><div class="row"><button class="b s" data-ficha="sector:tilos:S1">Ficha S1</button><button class="b s" data-ficha="sector:tilos:S3">Ficha S3</button><button class="b s" data-ficha="producto:proclaim">Ficha Proclaim</button><button class="b s" data-ficha="analisis:savia-s1">Savia S1</button></div><div class="row" style="margin:6px 0"><button class="b s${st.verProp ? " p" : ""}" data-verprop="1">🤖 ${st.verProp ? "Ocultar" : "Ver"} opciones sugeridas (opcional)</button></div>${st.verProp ? `<div class="note">Ya funciona en el piloto la receta de un sector con un producto; varios sectores, opciones lado a lado, aditivos y técnica son maqueta.</div><div class="note">Historia: Coragen (IRAC 28) hace 7 días en S1 · Nemesis (IRAC 6) hace 21 días en S3. Elige tú:</div>
   <table><tr><th></th><th>Producto</th><th>Modo</th><th>Carencia</th><th>Reingreso</th><th>Último uso aquí</th></tr>
   ${[["Proclaim Forte", "IRAC 6", "1 d", "12 h", "hace 21 días (S3)"], ["Success 48", "IRAC 5", "1 d", "falta en biblioteca", "nunca"], ["Belt 480 SC", "IRAC 28", "1 d", "falta en biblioteca", "⚠ hace 7 días (mismo modo)"]].map((o, i) => `<tr><td><input type="radio" name="op" data-opcion="${i}"${st.opcion === i ? " checked" : ""}></td><td>${o[0]}</td><td>${o[1]}</td><td>${o[2]}</td><td>${o[3]}</td><td>${o[4]}</td></tr>`).join("")}</table>
   <div class="note" style="margin-top:6px"><b>Aditivos:</b> surfactante 0,05 % · acidificante a pH 6 ${est("fu")} · <b>Técnica:</b> boquilla cono hueco, 8 bar, 1.000 L/ha ${est("fu")} · cantidades por sector y orden de carga calculados</div>
   <div class="note">S3 está en floración: la app revisa que la etiqueta lo permita en esa etapa ${est("fu")}</div>` : `<div class="note">Escribe o elige tú el producto desde las fichas. La app solo revisa la etiqueta (dosis, carencia, reingreso) y calcula cantidades.</div>`}</div>
  <h3>Otras órdenes que puedes dejar</h3><p class="note">Se crean solo si las marcas; nada sale sin tu aprobación.</p>
  ${ORDENES.filter((o) => o.id !== "O-101").map((o) => `<div class="card${o.est === "fu" ? " fu-box" : ""}"><b>${o.ic} ${esc(o.tipo)} · ${esc(o.sect)}</b> ${est(o.est)}<br><span class="note">${esc(o.txt)}</span><br><span class="note">Para: ${esc(PERFILES.find((p) => p.id === o.para).n)}</span></div>`).join("")}
  <div class="card fu-box">🔁 <b>Recordatorio de evaluación</b> <span class="chip">opcional</span> ${est("fu")}<br><span class="note">Si lo activas, en 7 días la app te pedirá evaluar la polilla en S1 y S3 (antes/después) y revisar la savia de S1 tras el fertirriego.</span></div>
  <button class="b p big" data-aprobar="1">Guardar y enviar lo que aprobé</button>`;

S.asesor_ordenes = () => `<h2>Órdenes</h2><p class="note">Cada orden avanza por etapas. Tú ves todas; cada responsable ve solo las suyas.</p>
  ${ORDENES.map((o) => `<div class="card"><b>${o.ic} ${esc(o.id)} · ${esc(o.tipo)}</b> ${est(o.est)}<br><span class="note">${esc(o.sect)} · ${esc(o.txt)}</span>
   <div class="row" style="margin-top:6px">${ETAPAS.map((e, i) => `<span class="chip" style="${i <= o.etapa ? "background:#1f6b3a;color:#fff" : ""}">${e}</span>`).join("")}</div></div>`).join("")}`;

S.asesor_mas = () => `<h2>Más</h2>
  <div class="grid2">
   <button class="tile" data-ir="oficina_predio">📚<br>Historia y memoria</button>
   <button class="tile" data-ir="oficina_analisis">🧫<br>Análisis</button>
   <button class="tile" data-ir="oficina_seguimiento">🔁<br>Seguimiento</button>
   <button class="tile" data-ir="oficina_sag">📒<br>Libro SAG</button>
   <button class="tile" data-ir="fin_resumen">💼<br>Honorarios</button>
   <button class="tile" data-ir="permisos">🔐<br>Permisos</button></div>
  <button class="b" style="width:100%;margin-top:8px" data-ir="ajustes">⚙ Ajustes (respaldo, sincronización, diagnóstico)</button>`;

/* ===== ASESOR EN EL COMPUTADOR ===== */
S.oficina_predio = () => `<h2>Historia · Agrícola Los Tilos</h2>
  <div class="card"><b>Pregúntale a la memoria del predio</b> ${est("pr")}<div class="q" style="margin:6px 0">«¿La pudrición apical de S4 coincide con riegos largos?»</div>
   <div class="note">Respuesta con citas a cada registro original (prueba NG-MEM con datos sintéticos).</div><div class="row" style="margin-top:6px">${abrir("memoria", "Abrir la demo")}</div></div>
  <h3>Línea de tiempo</h3>
  <div class="card">${[["08-12", "🧑‍🌾", "Recorrido: polilla S1 y S3, riego S4"], ["08-12", "🧪", "Receta O-101 aprobada y en ejecución"], ["01-12", "🧪", "Coragen en S1 (libro SAG folio 1)"], ["28-11", "🧫", "Savia S1: potasio bajo"], ["24-11", "📄", "Informe de visita enviado al productor"], ["17-11", "📟", "FitoPocket: CE alta a 30 cm en S4"]].map((x) => `<div class="li"><span>${x[1]} ${esc(x[2])}</span><span class="note">${x[0]}</span></div>`).join("")}</div>`;

S.oficina_analisis = () => `<h2>Análisis</h2>
  <div class="card fu-box"><b>Resultados</b> ${est("fu")} <span class="note">(heredaría la interpretación de FitoLab)</span>
   <table><tr><th>Tipo</th><th>Sector</th><th>Dato clave</th><th>Lectura</th></tr>
   <tr><td>Savia</td><td>S1</td><td>K⁺ 3.100 ppm</td><td><span class="sem a"></span>bajo</td></tr>
   <tr><td>Suelo</td><td>S4</td><td>CE extracto 1:2 = 2,8 dS/m</td><td><span class="sem r"></span>alta</td></tr>
   <tr><td>Agua</td><td>Pozo</td><td>Bicarbonatos 4,1 meq/L</td><td><span class="sem a"></span>acidificar</td></tr>
   <tr><td>Foliar</td><td>S2</td><td>Ca 2,9 %</td><td><span class="sem v"></span>normal</td></tr></table>
   <div class="note" style="margin-top:6px">Cada resultado queda como original (PDF del laboratorio) + lectura del asesor. La IA puede proponer interpretación; tú la apruebas.</div></div>
  <div class="card fu-box"><b>Muestras en camino</b> ${est("fu")}<div class="li"><span>Savia S1 · tomada hoy · etiqueta M-0412</span><span class="note">en laboratorio</span></div></div>
  <div class="card fu-box"><b>Calculadora de fertilizantes</b> ${est("fu")}<br><span class="note">Del análisis a la receta de fertirriego, con el motor de la Calculadora anterior (~1.000 casos probados). Genera la orden O-102.</span></div>`;

S.oficina_seguimiento = () => `<h2>Seguimiento y resultados</h2><p class="note">Después de ejecutar, se evalúa. Así la historia aprende qué funcionó.</p>
  <div class="card"><b>🧪 Polilla S1 · Coragen (01-12)</b> ${est("fu")}<div class="row"><span class="chip">Antes: 30 % de hojas con galerías</span><span class="chip">7 días después: 6 %</span></div><div class="okb">Eficaz · evaluado por el asesor</div></div>
  <div class="card"><b>⚗️ Potasio S1 · fertirriego</b> ${est("fu")}<div class="row"><span class="chip">Savia antes: 3.100 ppm</span><span class="chip">Después: pendiente (14 días)</span></div></div>
  <div class="card"><b>✂️ Labores del mes</b> ${est("fu")}<div class="note">8 de 10 cumplidas a tiempo</div><div class="bar"><i style="width:80%"></i></div></div>
  <div class="card"><b>💧 Riego S4</b> ${est("pr")}<div class="note">Agua disponible a 20 cm: 35 % antes del riego → 88 % 4 h después (FitoPocket P2)</div></div>`;

S.oficina_sag = () => `<h2>Libro de aplicaciones SAG</h2><div class="card"><b>Registro con los 10 campos de la Res. 7.093</b> ${est("op")}<br><span class="note">Funciona en el piloto: receta aprobada, registro del aplicador, reingreso y carencia calculados, planilla y PDF.</span><div class="row" style="margin-top:6px">${abrir("sag", "Abrir el libro real")}</div></div>
  <div class="card"><table><tr><th>Folio</th><th>SAG</th><th>Producto</th><th>Lote</th><th>Sector</th><th>Aplicador</th><th>Reingreso</th></tr><tr><td>1</td><td>1767</td><td>Coragen</td><td>L-123</td><td>S1</td><td>Juan</td><td>08-12 13:00</td></tr></table></div>`;

/* ===== FINANZAS (acceso económico restringido) ===== */
const bloqueo = () => `<div class="lock">🔒 <b>Sin acceso a información económica</b><br><span class="note">Solo la ven las personas que el asesor autoriza expresamente (ver Permisos).</span></div>`;
S.fin_resumen = () => !puedeEcon() ? bloqueo() : `<h2>Honorarios · diciembre</h2><p class="note">Regla: cada servicio prestado genera su cargo una sola vez. Montos sintéticos. ${est("fu")}</p>
  <div class="grid2"><div class="tile"><b>9</b>servicios prestados</div><div class="tile"><b>2</b>prefacturas por aprobar</div><div class="tile"><b>1</b>pago sin identificar</div><div class="tile"><b>$ 1,2 M</b>por cobrar</div></div>
  <h3>Servicios del mes (salen solos de los recorridos)</h3>
  <div class="card"><div class="li"><span>Cliente A · asesoría mensual (contrato)</span><span>$ 450.000</span></div><div class="li"><span>Cliente A · 4 visitas incluidas en el contrato</span><span class="note">sin cargo extra</span></div><div class="li"><span>Cliente A · análisis de savia (reembolso)</span><span>$ 38.000</span></div><div class="li"><span>Cliente B · 2 visitas por evento</span><span>$ 180.000</span></div></div>`;
S.fin_documentos = () => !puedeEcon() ? bloqueo() : `<h2>Prefacturas y documentos</h2>
  <div class="card"><b>Prefactura Cliente A · diciembre</b> ${est("fu")}<div class="note">Asesoría $ 450.000 + reembolso análisis $ 38.000 · retención según tabla vigente (2026: 15,25 % · 2027: 16 %)</div><div class="row" style="margin-top:6px"><button class="b s p" data-acc="Prefactura aprobada">Aprobar</button><button class="b s">Corregir</button></div></div>
  <div class="card"><b>Emisión</b> ${est("fu")}<div class="note">Fase 1: emites la boleta o factura en sii.cl (sin costo) y anotas el folio aquí. La clave tributaria nunca se entrega a terceros.</div></div>`;
S.fin_cobranza = () => !puedeEcon() ? bloqueo() : `<h2>Pagos, conciliación y cobranza</h2>
  <div class="card"><b>Conciliar con la cartola del banco</b> ${est("fu")}<div class="note">Importas el archivo del banco; la app propone qué pago corresponde a qué documento.</div>
   <div class="li"><span>05-12 · transferencia $ 405.000 → Cliente A, documento nov.</span><span class="okb" style="margin:0">calza</span></div>
   <div class="li"><span>06-12 · transferencia $ 120.000 · remitente desconocido</span><span class="warn" style="margin:0">asignar</span></div></div>
  <div class="card"><b>Estados de cuenta</b> ${est("fu")}<div class="li"><span>Cliente A</span><span>saldo $ 488.000 · al día</span></div><div class="li"><span>Cliente B</span><span>saldo $ 720.000 · <b style="color:#b3261e">45 días</b></span></div><button class="b s" data-acc="Recordatorio preparado (revísalo antes de enviar)">Preparar recordatorio de pago</button></div>
  <div class="card"><b>Gastos</b> ${est("fu")}<div class="li"><span>Combustible visitas</span><span>$ 64.000</span></div><div class="li"><span>Laboratorio (reembolsable a Cliente A)</span><span>$ 38.000</span></div></div>`;

/* ===== APLICADOR ===== */
S.aplicador_pend = () => `<h2>Mis aplicaciones</h2>
  <div class="card"><b>🧪 O-101 · Los Tilos · S1 + S3</b> ${est("op")}<br><span class="note">Aprobada hoy 12:40 · hacer hoy</span><div class="row" style="margin-top:6px"><button class="b p" data-ir="aplicador_aplicar">Abrir</button></div></div>
  <div class="card"><b>🧪 O-097 · San Ramón · S1</b><br><span class="note">Terminada ayer · registrada en el libro</span></div>`;
S.aplicador_aplicar = () => `<h2>O-101 · Preparar y aplicar</h2>
  <div class="card"><b>Mezcla por estanque de 400 L</b> ${est("fu")}<ol style="margin:6px 0;padding-left:20px"><li>Agua hasta la mitad + acidificante hasta pH 6</li><li>Proclaim Forte 100 g (premezcla)</li><li>Surfactante 200 cc</li><li>Completar con agua, agitar</li></ol>
   <div class="note">S1: 500 L de caldo · S3: 600 L · boquilla cono hueco, 8 bar, 1.000 L/ha</div></div>
  <div class="row"><button class="b p big" data-acc="Inicio registrado">Empecé</button></div>
  <div class="card"><b>Al terminar</b> ${est("op")}<div class="note">Lote de cada envase (o foto del envase ${est("fu")}), viento y observaciones. La app calcula desde qué hora se puede entrar.</div><div class="row" style="margin-top:6px">${abrir("sag", "Registrar en el piloto")}</div></div>`;
S.aplicador_hist = () => `<h2>Mis registros</h2><div class="card"><div class="li"><span>07-12 · San Ramón S1 · Proclaim Forte · lote L-120</span></div><div class="li"><span>01-12 · Los Tilos S1 · Coragen · lote L-123</span></div></div>`;

/* ===== REGADOR ===== */
S.regador_riegos = () => `<h2>Riegos</h2>
  <div class="card"><b>💧 S4 · regar 2 horas</b> ${est("pr")}<br><span class="note">Pedido por el asesor: agua disponible 35 % a 20 cm</span>
   <div class="row" style="margin-top:8px"><button class="b p big" data-acc="Riego avisado: S4">Regué S4</button></div></div>
  <div class="card fu-box"><b>⚗️ S1 · fertirriego con nitrato de potasio</b> ${est("fu")}<br><span class="note">3 kg por 1.000 m², repartido en 2 riegos</span></div>
  <div class="row">${abrir("regue", "Abrir «Regué» del piloto")}</div><p class="note">En el piloto, «Regué» aparece al entrar con el usuario regador.</p>`;

/* ===== ENCARGADO ===== */
S.encargado_tablero = () => `<h2>Los Tilos · hoy</h2>
  <div class="card">${predio().sectores.map((s) => `<div class="li"><span><span class="sem ${s.sem}"></span><b>${s.id}</b> ${esc(s.var)}</span><span class="note">${esc(s.semTxt)}</span></div>`).join("")}</div>
  <h3>Tareas del asesor para repartir</h3>
  ${ORDENES.filter((o) => o.para === "encargado").map((o) => `<div class="card fu-box"><b>${o.ic} ${esc(o.txt)}</b> ${est(o.est)}<br><span class="note">${esc(o.sect)}</span><div class="row" style="margin-top:6px"><select class="b s"><option>Equipo 1 (3 personas)</option><option>Equipo 2 (2 personas)</option></select><button class="b s p" data-acc="Tarea asignada">Asignar</button></div></div>`).join("")}
  <button class="b" style="width:100%" data-acc="Aviso enviado al asesor">⚠ Avisar un problema al asesor (foto o audio)</button>`;
S.encargado_avance = () => `<h2>Avance</h2><div class="card"><div class="li"><span>✂️ Desbrote S1 · Equipo 1</span><span class="note">3 de 4 naves</span></div><div class="bar"><i style="width:75%"></i></div>
  <div class="li"><span>🪢 Envoltura S2 · Equipo 2</span><span class="note">sin empezar</span></div><div class="li"><span>🧪 Aplicación O-101 · Juan</span><span class="note">en curso desde 08:10</span></div></div>
  <div class="note">El encargado no ve montos ni honorarios salvo que el asesor lo autorice.</div>`;

/* ===== TRABAJADOR ===== */
S.trabajador_tareas = () => `<h2>Mis tareas de hoy</h2>
  <div class="err">⛔ No entrar a S1 hasta las 13:00 (aplicación)</div>
  ${[["t1", "✂️ Desbrote y bajar plantas · S1 · naves 3 y 4"], ["t2", "🪢 Envoltura · S2 · líneas 1 a 10"]].map(([k, t]) => `<div class="card"><b>${t}</b> ${est("fu")}<div class="row" style="margin-top:8px"><button class="b${st.hechos[k] ? "" : " p"}" data-hecho="${k}">${st.hechos[k] ? "✔ Hecho" : "Marcar hecho"}</button><button class="b" data-acc="Foto agregada">📷 Foto</button></div></div>`).join("")}
  <p class="note">Botones grandes, sin montos ni recetas químicas. Funciona sin señal.</p>`;

/* ===== PRODUCTOR ===== */
S.productor_campo = () => `<h2>Mi campo · Los Tilos</h2>
  <div class="card">${predio().sectores.map((s) => `<div class="li"><span><span class="sem ${s.sem}"></span><b>${s.id}</b> ${esc(s.esp)} ${esc(s.var)}</span><span class="note">${esc(s.semTxt)}</span></div>`).join("")}</div>
  <div class="leyenda"><span><span class="sem v"></span>libre</span><span><span class="sem a"></span>no entrar (reingreso)</span><span><span class="sem r"></span>no cosechar (carencia)</span><span><span class="sem z"></span>riego</span></div>
  <div class="card"><b>Esta semana</b> ${est("fu")}<div class="li"><span>Aplicación contra polilla en S1 y S3 (aprobada por el asesor)</span></div><div class="li"><span>Fertirriego con potasio en S1</span></div><div class="li"><span>Desbrote y envoltura</span></div></div>`;
S.productor_informes = () => `<h2>Informes</h2><div class="card fu-box"><div class="li"><span>📄 Visita 24-11 · resumen, fotos y recomendaciones</span><span class="note">PDF</span></div><div class="li"><span>📄 Visita 08-12</span><span class="note">en revisión del asesor</span></div></div>${est("fu")}`;
S.productor_cuenta = () => !puedeEcon() ? bloqueo() : `<h2>Mi cuenta</h2><div class="card">${est("fu")}<div class="li"><span>Asesoría diciembre</span><span>$ 450.000</span></div><div class="li"><span>Análisis de savia</span><span>$ 38.000</span></div><div class="li"><span><b>Saldo</b></span><span><b>$ 488.000</b></span></div></div><p class="note">Solo ve su propia cuenta, y solo si el asesor lo autoriza.</p>`;

/* ===== COMUNES ===== */
S.permisos = () => `<h2>Permisos</h2><p class="note">Cada persona tiene su usuario. Los permisos se dan y se quitan; quitar uno borra sus copias del teléfono (ya probado en el piloto ${est("op")}).</p>
  <div class="card"><table class="prof"><tr><th style="text-align:left">Quién</th><th>Agronomía</th><th>Recetas</th><th>Montos</th></tr>
  ${[["Asesor", "todo", "aprueba", "sí"], ["Administración", "—", "—", "autorizada"], ["Aplicador", "sus sectores", "las suyas", "no"], ["Regador", "su sector", "riego", "no"], ["Encargado", "su campo", "ve", st.permisos.encargadoCostos ? "costos" : "no"], ["Trabajador", "sus tareas", "no", "no"], ["Productor", "su campo", "ve", st.permisos.productorCuenta ? "su cuenta" : "no"], ["Agente IA", "lee y propone", "propone", "nunca"]].map((r) => `<tr><td style="text-align:left">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join("")}</table></div>
  <div class="card"><b>Acceso económico</b> ${est("fu")}<label style="display:flex;gap:8px;margin-top:8px"><input type="checkbox" data-perm="productorCuenta"${st.permisos.productorCuenta ? " checked" : ""}> El productor ve su propio estado de cuenta</label><label style="display:flex;gap:8px;margin-top:6px"><input type="checkbox" data-perm="encargadoCostos"${st.permisos.encargadoCostos ? " checked" : ""}> El encargado ve costos de insumos</label></div>`;
S.ajustes = () => `<h2>Ajustes</h2><div class="card"><div class="li"><span>Sincronización</span><span class="note">${st.sinSenal ? `sin señal · ${st.cola} pendiente(s)` : "al día"} ${est("op")}</span></div><div class="li"><span>Respaldo en paquete .zip con huellas</span>${est("op")}</div><div class="li"><span>Diagnóstico del teléfono</span>${est("op")}</div><div class="li"><span>Instrumento FitoPocket (Bluetooth)</span>${est("pr")}</div></div><div class="card"><b>Automatización</b> <span class="note">(todo opcional; se puede apagar)</span> ${est("fu")}${[["sugerencias", "Sugerir opciones de producto al armar recetas"], ["informe", "Armar borrador del informe de visita"], ["recordatorios", "Recordar evaluaciones pendientes"], ["ia", "Consultas a la IA (requiere autorización con datos reales)"]].map(([k, t]) => `<label style="display:flex;gap:8px;margin-top:6px"><input type="checkbox" data-auto="${k}"${st.auto[k] ? " checked" : ""}> ${t}</label>`).join("")}</div><button class="b" style="width:100%" data-otro="1">Cambiar de perfil</button>`;


/* ---------- PRINCIPIO RECTOR (director, 08-12-2026): la información primero. Buscar, fichas, filtros y líneas de tiempo;
   la automatización y la IA son opcionales y se piden con un botón. ---------- */
const CAPA = { original: ["original", "#1f6b3a"], interpretacion: ["interpretación", "#1f5fa8"], propuesta: ["propuesta", "#b26b00"], decision: ["decisión aprobada", "#5b2c83"] };
const capa = (k) => `<span class="est" style="background:${CAPA[k][1]}">${CAPA[k][0]}</span>`;
const REG = [
  ["2026-12-08", "agronómica", "🎙", "Dictado de visita", "tilos", "S1", "«Harta polilla del tomate en hojas nuevas, alta presión. Ausencia de oídio.»", "original", "sector:tilos:S1"],
  ["2026-12-08", "agronómica", "🔍", "Lectura del dictado", "tilos", "S1", "Polilla del tomate, presión alta; oídio: no (confirmado por el asesor)", "interpretacion", "sector:tilos:S1"],
  ["2026-12-08", "agronómica", "📟", "Medición FitoPocket P2", "tilos", "S4", "10 cm 71 % · 20 cm 35 % · 30 cm 58 % de agua disponible · último riego hace 20 h", "original", "sector:tilos:S4"],
  ["2026-12-08", "agronómica", "🧪", "Receta O-101 aprobada", "tilos", "S1", "Proclaim Forte 250 g/ha + surfactante 0,05 % · S1 y S3 · asesor", "decision", "producto:proclaim"],
  ["2026-12-08", "agronómica", "🧪", "Libro SAG folio 2", "tilos", "S3", "Proclaim Forte SAG 1810 · lote L-130 · reingreso 12 h · aplicador Juan", "original", "producto:proclaim"],
  ["2026-12-01", "agronómica", "🧪", "Libro SAG folio 1", "tilos", "S1", "Coragen SAG 1767 · lote L-123 · 150 cc/ha · reingreso 4 h", "original", "producto:coragen"],
  ["2026-11-28", "agronómica", "🧫", "Análisis de savia", "tilos", "S1", "K⁺ 3.100 ppm (bajo) · NO₃⁻ 900 ppm · PDF del laboratorio adjunto", "original", "analisis:savia-s1"],
  ["2026-11-28", "agronómica", "🧫", "Lectura del análisis de savia", "tilos", "S1", "Potasio bajo para cuaja: subir K en fertirriego", "interpretacion", "analisis:savia-s1"],
  ["2026-11-24", "agronómica", "📄", "Informe de visita enviado", "tilos", null, "Resumen, 6 fotos y 3 recomendaciones · enviado al productor", "decision", "predio:tilos"],
  ["2026-11-17", "agronómica", "📟", "FitoPocket: CE alta a 30 cm", "tilos", "S4", "CE 3,4 dS/m a 30 cm tras 3 riegos largos", "original", "sector:tilos:S4"],
  ["2026-11-10", "agronómica", "📷", "Foto pudrición apical", "tilos", "S4", "12 frutos con pudrición apical en línea 7", "original", "sector:tilos:S4"],
  ["2026-12-07", "agronómica", "🎙", "Dictado de visita", "sanramon", "S2", "«Pimiento con trips en flores, pocos.»", "original", "sector:sanramon:S2"],
  ["2026-12-05", "técnica", "🔧", "Calibración bomba 2", "tilos", null, "Caudal 1,2 L/min por boquilla, cono hueco, 8 bar · encargado", "original", "predio:tilos"],
  ["2026-11-30", "técnica", "💧", "Análisis de agua del pozo", "tilos", null, "pH 7,8 · bicarbonatos 4,1 meq/L · CE 0,9 dS/m", "original", "analisis:agua-pozo"],
  ["2026-12-06", "comercial", "🧾", "Cotización Proclaim Forte", null, null, "Proveedor 1: 3 ofertas comparadas, vigencia 15 días", "original", "producto:proclaim"],
  ["2026-12-02", "comercial", "🧾", "Cotización nitrato de potasio", null, null, "Proveedor 2: precio por saco 25 kg, entrega en 48 h", "original", "producto:nk"],
  ["2026-12-04", "investigación", "📚", "Artículo: resistencia de Tuta a diamidas", null, null, "Resumen y PDF guardado · relacionado con rotación IRAC 28", "original", "producto:coragen"],
  ["2026-11-20", "investigación", "📚", "Ensayo propio: dosis de potasio en cuaja", "tilos", "S1", "Diseño, 3 tratamientos de K, resultados por cosechar", "original", "predio:tilos"],
  ["2026-12-01", "administrativa", "📝", "Contrato de asesoría Cliente A", "tilos", null, "Mensual, incluye 4 visitas · vigente hasta 06-2027", "original", "cliente:A", 1],
  ["2026-12-05", "administrativa", "💰", "Pago recibido Cliente A", "tilos", null, "Transferencia $ 405.000 · calza con documento de noviembre", "original", "cliente:A", 1],
  ["2026-12-06", "administrativa", "💰", "Pago sin identificar", null, null, "Transferencia $ 120.000 · remitente desconocido", "original", "cliente:B", 1],
  ["2026-11-30", "administrativa", "🧾", "Boleta de honorarios noviembre", "tilos", null, "Folio anotado desde sii.cl · retención según tabla", "original", "cliente:A", 1],
].map(([f, area, ic, tit, predio, sector, det, capa, ref, econ]) => ({ f, area, ic, tit, predio, sector, det, capa, ref, econ: !!econ }));
const FICHAS = {
  predio: { n: "Predios", ic: "🏡", items: PREDIOS.map((p) => ({ id: p.id, n: p.n, d: p.cliente + " · " + p.sectores.length + " sectores" })) },
  sector: { n: "Sectores", ic: "🌱", items: PREDIOS.flatMap((p) => p.sectores.map((s) => ({ id: p.id + ":" + s.id, n: p.n + " · " + s.id, d: s.esp + " " + s.var + " · " + s.fen }))) },
  producto: { n: "Productos", ic: "🧴", items: [{ id: "coragen", n: "Coragen", d: "SAG 1767 · clorantraniliprol · IRAC 28 · carencia 1 d · reingreso 4 h" }, { id: "proclaim", n: "Proclaim Forte", d: "SAG 1810 · emamectina · IRAC 6 · carencia 1 d · reingreso 12 h" }, { id: "nk", n: "Nitrato de potasio", d: "Fertilizante · sin registro SAG de plaguicida" }] },
  analisis: { n: "Análisis", ic: "🧫", items: [{ id: "savia-s1", n: "Savia · Los Tilos S1", d: "28-11 · K bajo" }, { id: "agua-pozo", n: "Agua · pozo Los Tilos", d: "30-11 · bicarbonatos altos" }] },
  cliente: { n: "Clientes", ic: "🤝", econ: true, items: [{ id: "A", n: "Cliente A", d: "Agrícola Los Tilos · contrato mensual" }, { id: "B", n: "Cliente B", d: "Parcela San Ramón · por visita" }] } };
const nrm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const nombrePredio = (id) => (PREDIOS.find((p) => p.id === id) || {}).n || "";
const visibles = () => REG.filter((r) => (!r.econ || puedeEcon()) && (st.perfil !== "productor" || r.predio === "tilos"));
const fDia = (f) => f.slice(8, 10) + "-" + f.slice(5, 7);
const filaReg = (r) => `<div class="li"><span>${r.ic} <b>${esc(r.tit)}</b>${r.predio ? ` · <span class="note">${esc(nombrePredio(r.predio))}${r.sector ? " " + r.sector : ""}</span>` : ""}<br><span class="note">${esc(r.det)}</span><br>${capa(r.capa)} <span class="chip">${esc(r.area)}</span>${r.ref && !(pantalla === "ficha" && r.ref === st.ficha) ? ` <button class="b s" data-ficha="${esc(r.ref)}">ver ficha</button>` : ""}</span><span class="note" style="white-space:nowrap">${fDia(r.f)}</span></div>`;
const AREAS = ["todas", "agronómica", "técnica", "comercial", "investigación", "administrativa"];
st.q = st.q || ""; st.area = st.area || "todas"; st.fpredio = st.fpredio || ""; st.per = st.per || "todo";
function buscar() {
  const q = nrm(st.q).split(/\s+/).filter(Boolean); const hoy = "2026-12-08";
  const lim = { "7": "2026-12-01", "30": "2026-11-08", todo: "" }[st.per];
  return visibles().filter((r) => (st.area === "todas" || r.area === st.area) && (!st.fpredio || r.predio === st.fpredio) && r.f >= lim && r.f <= hoy
    && q.every((w) => nrm([r.tit, r.det, r.area, r.sector, nombrePredio(r.predio)].join(" ")).includes(w))).sort((a, b) => b.f.localeCompare(a.f));
}
S.inicio = () => `<h2>Buscar</h2>
  <input id="q" class="b" style="width:100%" placeholder="Ej.: potasio S1, Coragen, pudrición apical, pago" value="${esc(st.q)}" autocomplete="off">
  <div class="row" style="margin-top:6px">${AREAS.filter((a) => a !== "administrativa" || puedeEcon()).map((a) => `<button class="b s${st.area === a ? " p" : ""}" data-area="${a}">${a}</button>`).join("")}</div>
  <div class="row" style="margin-top:6px">${st.perfil === "productor" ? "" : `<select class="b s" id="fPredio"><option value="">Todos los predios</option>${PREDIOS.map((p) => `<option value="${p.id}"${st.fpredio === p.id ? " selected" : ""}>${esc(p.n)}</option>`).join("")}</select>`}
   <select class="b s" id="fPer">${[["7", "Últimos 7 días"], ["30", "Últimos 30 días"], ["todo", "Todo"]].map(([v, t]) => `<option value="${v}"${st.per === v ? " selected" : ""}>${t}</option>`).join("")}</select></div>
  <div class="card" style="margin-top:8px" id="res"></div>
  <div class="card fu-box"><b>🤖 Preguntar a la IA</b> <span class="chip">opcional</span> ${est("pr")}<br><span class="note">Para preguntas que no resuelve el buscador. Responde citando cada registro original. Con datos reales requiere autorización.</span><div class="row" style="margin-top:6px">${abrir("memoria", "Probar con datos sintéticos")}</div></div>
  <div class="leyenda">${Object.keys(CAPA).map((k) => capa(k)).join(" ")}</div>`;
const pintarRes = () => { const r = buscar(); const el = $("res"); if (!el) return; el.innerHTML = `<div class="note">${r.length} registro(s) · del más reciente al más antiguo ${est("pr")}</div>` + (r.map(filaReg).join("") || '<p class="note">Nada con esos filtros.</p>'); };
S.fichas = () => `<h2>Fichas</h2><p class="note">Todo lo relacionado con cada cosa, en un solo lugar.</p><div class="grid2">${Object.entries(FICHAS).filter(([, f]) => !f.econ || puedeEcon()).map(([k, f]) => `<button class="tile" data-lista="${k}"><b>${f.ic}</b>${f.n}</button>`).join("")}</div>
  ${st.lista ? `<h3>${FICHAS[st.lista].n}</h3><div class="card">${FICHAS[st.lista].items.map((i) => `<div class="li"><span><b>${esc(i.n)}</b><br><span class="note">${esc(i.d)}</span></span><button class="b s" data-ficha="${st.lista}:${i.id}">abrir</button></div>`).join("")}</div>` : ""}`;
S.ficha = () => { const [k, ...rest] = (st.ficha || "").split(":"); const id = rest.join(":"); const f = FICHAS[k]; const it = f && f.items.find((i) => i.id === id);
  if (!it || (f.econ && !puedeEcon())) return bloqueo();
  const rel = visibles().filter((r) => r.ref === st.ficha || (k === "predio" && r.predio === id) || (k === "sector" && r.predio + ":" + r.sector === id)).sort((a, b) => b.f.localeCompare(a.f));
  const s = k === "sector" ? PREDIOS.find((p) => p.id === id.split(":")[0]).sectores.find((x) => x.id === id.split(":")[1]) : null;
  return `<button class="b s" data-ir="fichas">← Fichas</button><h2>${f.ic} ${esc(it.n)}</h2><div class="card">${esc(it.d)}${s ? `<br><span class="chip"><span class="sem ${s.sem}"></span>${esc(s.semTxt)}</span> <span class="chip">${s.amb} · ${String(s.ha).replace(".", ",")} ha</span>` : ""}
   ${k === "producto" ? `<div class="note" style="margin-top:6px">Etiqueta SAG con huella, usos autorizados en tomate, dónde y cuándo se aplicó, cotizaciones y artículos relacionados.</div>` : ""}</div>
   <h3>Línea de tiempo (${rel.length})</h3><div class="card">${rel.map(filaReg).join("") || '<p class="note">Sin registros relacionados en la maqueta.</p>'}</div>`; };
S.oficina_mas = () => `<h2>Más</h2><div class="grid2"><button class="tile" data-ir="oficina_sag">📒<br>Libro SAG</button><button class="tile" data-ir="fin_resumen">💼<br>Honorarios</button><button class="tile" data-ir="oficina_predio">📚<br>Memoria del predio</button><button class="tile" data-ir="permisos">🔐<br>Permisos</button></div>`;

/* ---------- pestañas por perfil ---------- */
const TABS = {
  asesor: [["🔎", "Buscar", "inicio"], ["🗂", "Fichas", "fichas"], ["🚶", "Recorrido", "asesor_hoy"], ["📋", "Órdenes", "asesor_ordenes"], ["☰", "Más", "asesor_mas"]],
  oficina: [["🔎", "Buscar", "inicio"], ["🗂", "Fichas", "fichas"], ["🧫", "Análisis", "oficina_analisis"], ["🔁", "Resultados", "oficina_seguimiento"], ["☰", "Más", "oficina_mas"]],
  aplicador: [["🧪", "Pendientes", "aplicador_pend"], ["🛢", "Aplicar", "aplicador_aplicar"], ["🗂", "Registros", "aplicador_hist"]],
  regador: [["💧", "Riegos", "regador_riegos"]],
  encargado: [["🏠", "Hoy", "encargado_tablero"], ["📈", "Avance", "encargado_avance"]],
  trabajador: [["✅", "Mis tareas", "trabajador_tareas"]],
  productor: [["🏡", "Mi campo", "productor_campo"], ["🔎", "Buscar", "inicio"], ["📄", "Informes", "productor_informes"], ["💲", "Mi cuenta", "productor_cuenta"]],
  finanzas: [["🔎", "Buscar", "inicio"], ["💼", "Resumen", "fin_resumen"], ["🧾", "Documentos", "fin_documentos"], ["🏦", "Cobranza", "fin_cobranza"], ["🔐", "Permisos", "permisos"]] };
let pantalla = null;
function pintar() {
  const p = PERFILES.find((x) => x.id === st.perfil);
  $("quien").textContent = p ? p.ic + " " + p.n + " ▾" : "Elegir perfil";
  $("redTxt").textContent = st.sinSenal ? `📴 Sin señal · ${st.cola} cambio(s) guardado(s) en el teléfono` : "📶 Con señal · todo sincronizado";
  $("redBtn").textContent = st.sinSenal ? "Volver la señal" : "Simular sin señal";
  if (!p) { $("tabs").innerHTML = ""; $("main").innerHTML = S.elegir(); return; }
  const tabs = TABS[st.perfil]; if (!pantalla) pantalla = tabs[0][2];
  $("tabs").innerHTML = tabs.map(([ic, n, k]) => `<button data-ir="${k}" aria-current="${k === pantalla}"><b>${ic}</b>${n}</button>`).join("") + `<button data-ir="ajustes" aria-current="${pantalla === "ajustes"}"><b>⚙</b>Ajustes</button>`;
  $("main").innerHTML = (S[pantalla] || S.elegir)(); window.scrollTo(0, 0); if (pantalla === "inicio") pintarRes();
}
const ahora = () => new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const CAPT = {
  dictado: { ic: "🎙", t: "«Harta polilla del tomate en hojas nuevas, alta presión. Ausencia de oídio.»", ent: "polilla del tomate, presión alta · ¿oídio? (pregunta abajo)", duda: true },
  foto: { ic: "📷", t: "Foto de hoja con galerías", ent: "adjunta a la observación de polilla" },
  medir: { ic: "📟", t: "Punto P2: 10 cm 71 % · 20 cm 62 % · 30 cm 58 % de agua disponible", ent: "último riego hace 20 h (aviso del regador)" },
  sanidad: { ic: "🔍", t: "Conteo: 12 de 40 hojas con galerías (30 %)", ent: "queda como línea base para evaluar la eficacia" },
  muestra: { ic: "🧫", t: "Muestra de savia, etiqueta M-0412", ent: "pendiente de resultado del laboratorio" },
  labor: { ic: "✂️", t: "Desbrote atrasado en naves 3 y 4", ent: "propone orden de labor para el encargado" } };
document.addEventListener("click", (e) => {
  const t = e.target.closest("button,input,a"); if (!t) return;
  const d = t.dataset;
  if (t.id === "quien" || d.otro) { st.perfil = null; pantalla = null; guardar(); return pintar(); }
  if (t.id === "redBtn") { st.sinSenal = !st.sinSenal; if (!st.sinSenal && st.cola) { toast(`Señal de vuelta: ${st.cola} cambio(s) enviado(s)`); st.cola = 0; } guardar(); return pintar(); }
  if (d.perfil) { st.perfil = d.perfil; pantalla = null; guardar(); return pintar(); }
  if (d.ir) { pantalla = d.ir; return pintar(); }
  if (d.sector) { st.sector = d.sector; guardar(); return pintar(); }
  if (d.cap) { const c = CAPT[d.cap]; st.capt.unshift({ ic: c.ic, s: st.sector, t: c.t, ent: c.ent, h: ahora() }); if (c.duda) st.duda = true; accion("Registrado en " + st.sector); return pintar(); }
  if (d.duda) { st.duda = null; st.capt.unshift({ ic: "✔", s: st.sector, t: d.duda === "si" ? "Confirmaste: hay oídio" : "Confirmaste: no hay oídio", h: ahora() }); accion("Anotado"); return pintar(); }
  if (d.opcion) { st.opcion = +d.opcion; guardar(); return; }
  if (d.aprobar) { accion("Órdenes aprobadas: cada responsable recibe la suya"); pantalla = "asesor_ordenes"; return pintar(); }
  if (d.hecho) { st.hechos[d.hecho] = !st.hechos[d.hecho]; accion(st.hechos[d.hecho] ? "Marcado como hecho" : "Desmarcado"); return pintar(); }
  if (d.perm) { st.permisos[d.perm] = t.checked; accion("Permiso cambiado"); return; }
  if (d.area) { st.area = d.area; guardar(); return pintar(); }
  if (d.lista) { st.lista = d.lista; guardar(); return pintar(); }
  if (d.ficha) { st.ficha = d.ficha.split(":")[0] === "sector" || FICHAS[d.ficha.split(":")[0]] ? d.ficha : null; if (st.ficha) { const dl = $("dlg"); if (dl.open) dl.close(); pantalla = "ficha"; return pintar(); } return; }
  if (d.verprop) { st.verProp = !st.verProp; guardar(); return pintar(); }
  if (d.auto) { st.auto[d.auto] = t.checked; accion("Ajuste cambiado"); return; }
  if (d.acc) { accion(d.acc); }
});
document.addEventListener("input", (e) => { if (e.target.id === "q") { st.q = e.target.value; guardar(); pintarRes(); } });
document.addEventListener("change", (e) => { if (e.target.id === "fPredio") { st.fpredio = e.target.value; guardar(); return pintarRes(); } if (e.target.id === "fPer") { st.per = e.target.value; guardar(); return pintarRes(); } if (e.target.id === "selPredio") { st.predio = e.target.value; st.sector = predio().sectores[0].id; guardar(); pintar(); } });
pintar();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
