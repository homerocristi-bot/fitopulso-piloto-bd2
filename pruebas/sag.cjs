// Pruebas de la lógica SAG (node pruebas/sag.cjs). Datos sintéticos de tomate.
const S = require("../sag.js"), C = require("../sag-catalogo.js");
let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) f++; console.log((c ? "✓ " : "✗ ") + m); };
const s1 = { n: "Sector 1", d: "Invernadero · tomate larga vida · 0,5 ha" }, s4 = { n: "Sector 4", d: "Aire libre · tomate industrial · 2,0 ha" }, pr = { id: "p-tilos" };
// detección
let d = S.detectarPlagas("Sector 1: harta polilla del tomate en hojas, mucha presión. No hay oídio. Hay que desbrotar.");
ok(d.length === 1 && d[0].id === "tuta" && d[0].alta, "detecta tuta con presión alta y no cuenta «no hay oídio»");
ok(S.detectarPlagas("se ve ovidio y bottitis en el sector 3").map((x) => x.id).join() === "oidio,botritis", "reconoce errores de dictado: ovidio=oídio, bottitis=botritis");
ok(S.detectarPlagas("mosca blanca en las hojas bajas")[0]?.id === "mosquita", "mosca blanca = mosquita blanca");
ok(S.superficieHa(s1.d) === 0.5 && S.superficieHa(s4.d) === 2, "superficie del sector");
// ambiente
ok(S.usosPara(C, "tuta", s4.d).every((u) => u.ambiente !== "invernadero"), "al aire libre no propone usos solo de invernadero (Belt, Proclaim Forte)");
ok(S.usosPara(C, "tuta", s1.d).some((u) => u.prod === "Proclaim Forte"), "en invernadero sí los considera");
const dif = S.usosPara(C, "alternaria", s1.d).filter((u) => u.sag === "2993");
ok(dif.length === 1 && dif[0].ambiente === "invernadero", "Difenoconazol en invernadero usa solo su fila de invernadero");
// propuesta + rotación
let p = S.proponer({ texto: "polilla del tomate en el sector 1, alta presión", predio: pr, sector: s1, catalogo: C });
const u0 = C.find((u) => u.uso === p.items[0].uso);
ok(p.items.length === 1 && u0.reingreso_h != null, "sin historial: prefiere producto con reingreso validado (" + u0.prod + ")");
ok(p.items[0].dosis === (u0.dosis.max ?? u0.dosis.min), "presión alta → dosis máxima de etiqueta");
const hist = [{ predio_id: "p-tilos", sector: "Sector 1", termino: "2026-12-01T12:00:00Z", moa: S.moaDe(u0) }];
p = S.proponer({ texto: "polilla del tomate", predio: pr, sector: s1, catalogo: C, aplicaciones: hist });
const u1 = C.find((u) => u.uso === p.items[0].uso);
ok(!S.moaDe(u1).some((m) => S.moaDe(u0).includes(m)), "con historial: rota modo de acción (" + u0.moa + " → " + u1.moa + ")");
p = S.proponer({ texto: "polilla del tomate, aplicar Coragen", predio: pr, sector: s4, catalogo: C, aplicaciones: hist });
ok(C.find((u) => u.uso === p.items[0].uso).prod === "Coragen", "producto nombrado en el dictado tiene prioridad");
// validación receta
const cor = C.find((u) => u.prod === "Coragen" && /tuta/i.test(u.problema)), ver = C.find((u) => u.prod.startsWith("VERTIMEC") && /tuta/i.test(u.problema));
let v = S.validarReceta({ items: [{ uso: cor.uso, dosis: 200 }], mojamiento_Lha: 800 }, C, "2026-12-07");
ok(!v.ok && /fuera de etiqueta/.test(v.bloqueos[0]), "bloquea dosis fuera de etiqueta (Coragen 200 cc/ha)");
v = S.validarReceta({ items: [{ uso: ver.uso, dosis: 80 }], mojamiento_Lha: 800 }, C, "2026-12-07");
ok(!v.ok && v.bloqueos.some((b) => /reingreso/.test(b)), "bloquea si falta reingreso no validado (Vertimec)");
ok(!v.bloqueos.some((b) => /mínimo/.test(b)), "Vertimec 80 cc/100 L × 800 L/ha = 0,64 L/ha: sobre el mínimo areal, sin bloqueo");
v = S.validarReceta({ items: [{ uso: ver.uso, dosis: 70, reingreso_h_asesor: 12 }], mojamiento_Lha: 500 }, C, "2026-12-07");
ok(!v.ok && v.bloqueos.some((b) => /mínimo/.test(b)), "bloquea bajo el mínimo areal de etiqueta (70 cc × 500 L = 0,35 L/ha < 0,5)");
v = S.validarReceta({ items: [{ uso: ver.uso, dosis: 80, reingreso_h_asesor: 12 }], mojamiento_Lha: 800 }, C, "2026-12-07");
ok(v.ok && v.avisos.some((a) => /escrito por el asesor/.test(a)), "reingreso escrito por el asesor: se acepta y queda marcado como no validado");
v = S.validarReceta({ items: [{ uso: ver.uso, dosis: 80, reingreso_h_asesor: "" }], mojamiento_Lha: 800 }, C, "2026-12-07");
ok(!v.ok, "reingreso vacío no se toma como cero");
const sw = C.find((u) => u.sag === "2357");
v = S.validarReceta({ items: [{ uso: sw.uso, dosis: 1, reingreso_h_asesor: 4 }], mojamiento_Lha: 800 }, C, "2027-03-01");
ok(!v.ok && v.bloqueos.some((b) => /vencido/.test(b)), "bloquea registro SAG vencido (Switch vence 2027-02-28)");
// límites y fechas
const nem = C.find((u) => u.sag === "1883" && /tuta/i.test(u.problema));
const lim = S.limitesMezcla([{ uso: cor.uso, dosis: 150 }, { uso: nem.uso, dosis: 300 }], C);
ok(lim.carencia_d === 7 && lim.carencia_prod === "Nemesis 5 SG" && lim.reingreso_h === 12, "mezcla: manda la carencia y el reingreso más restrictivos (7 d, 12 h)");
const fe = S.fechasDesde("2026-12-07T14:30:00-03:00", lim);
ok(fe.reingreso_desde === "2026-12-08T05:30:00.000Z", "reingreso = término + 12 h (" + fe.reingreso_desde + ")");
ok(fe.cosecha_desde_dia.slice(0, 10) === "2026-12-14", "cosecha desde = día de término + 7");
// cantidades
let q = S.cantidades(cor, 150, 800, 0.5); ok(q.total === 75 && q.por_100L === 18.75 && q.caldo_L === 400, "Coragen 150 cc/ha en 0,5 ha = 75 cc, 400 L de caldo");
q = S.cantidades(ver, 80, 1000, 2); ok(q.total === 1600 && q.por_ha === 800, "Vertimec 80 cc/100 L, 1000 L/ha, 2 ha = 1600 cc");
// ejecución
const rec = { items: [{ uso: cor.uso, dosis: 150, plaga_n: "Polilla del tomate" }], mojamiento_Lha: 800, autor: "Asesor Prueba" };
let ej = { aplicador: { nombre: "" }, equipo: { tipo: "" }, inicio: "2026-12-07T10:00", termino: "2026-12-07T09:00", mojamiento_Lha: 800, items: [{ uso: cor.uso, dosis: 150, lote: "" }] };
v = S.validarEjecucion(ej, rec, C);
ok(!v.ok && v.bloqueos.length === 4, "ejecución: exige aplicador, equipo, horario coherente y lote (" + v.bloqueos.length + ")");
ej = { aplicador: { nombre: "Juan Aplicador" }, equipo: { tipo: "Bomba de espalda", calibrado: "2026-11-30" }, inicio: "2026-12-07T10:00:00-03:00", termino: "2026-12-07T11:00:00-03:00", mojamiento_Lha: 800, viento_kmh: 5, items: [{ uso: cor.uso, dosis: 150, lote: "L-2026-0042" }], creado: "2026-12-07T14:05:00Z" };
v = S.validarEjecucion(ej, rec, C); ok(v.ok && !v.avisos.length, "ejecución completa sin avisos");
ej.calculos = { ...S.limitesMezcla(ej.items, C), ...S.fechasDesde(ej.termino, S.limitesMezcla(ej.items, C)) }; ej.sha256 = "ab".repeat(32);
const fil = S.filasLibro([{ ej, receta: rec, lugar: "Agrícola Los Tilos · Sector 1", variedad: "Tomate larga vida" }], C);
ok(fil.length === 1 && fil[0][1] === "1767" && fil[0][3] === "L-2026-0042" && fil[0][5] === "10:00–11:00" && fil[0][11] === "07-12-2026 15:00", "libro: N° SAG, lote, horario y reingreso (11:00 + 4 h = 15:00) " + JSON.stringify(fil[0].slice(0, 12)));
ok(S.COLUMNAS.slice(1, 12).length === 11 && fil[0].slice(1, 12).every((x) => String(x).trim()), "libro: los 10 campos de la Res. 7.093 tienen valor (horario y fecha separados)");
const out = S.csv(fil); ok(out.startsWith("\ufeff") && out.split("\r\n").length === 2, "CSV con BOM para Excel");
ok(S.canon({ b: 1, a: [2, { d: 1, c: 2 }], sha256: "x" }) === '{"a":[2,{"c":2,"d":1}],"b":1}', "forma canónica para la huella (sin el campo sha256)");
console.log(`\n${n - f}/${n} correctas`); if (f) process.exitCode = 1;
