# FitoPulso · PILOTO BD-2 (copia de prueba, datos sintéticos)

Copia aislada de la PWA de captura (v2026.12.04-3) conectada al proyecto piloto Supabase + PowerSync (`fitopulso-ng-piloto`).
**Sólo datos sintéticos.** No es la app publicada: usa su propia base local (`fitopulso-piloto-bd2`) y su propia caché, para no tocar lo capturado con la app oficial.

- Cambios respecto de la app: dirección `powersync:<org>` en `sync.js`, inicio de sesión de prueba y reintento periódico (`piloto.js`), nombres propios de base local y caché, aviso de piloto.
- Adaptador Supabase + PowerSync: `ps/` (compilado) y `fuente-adaptador/` (fuente; `npx vite build`).
- La clave incluida es la **publicable** del proyecto (no secreta). La seguridad la dan RLS y la verificación SHA-256 en el servidor.
- Origen de la decisión: NG-BD-2 en el buzón del proyecto.

## 2026.12.07-7 · NG-SAG-1: flujo de aplicaciones y libro SAG
Sección «5. Aplicaciones y libro SAG»: visita dictada → propuesta por reglas (IA real pendiente de autorización) → receta aprobada por el asesor → aplicación registrada por el aplicador → libro con los 10 campos de la Res. Ex. SAG 7.093/2025, reingreso y carencia calculados, planilla CSV e impresión.
- `sag-catalogo.js`: extracto (36 usos foliares de tomate) de la Biblioteca regulatoria de FitoPulso Aplicaciones 2025, con etiqueta y huella SHA-256. Reingreso solo donde la biblioteca lo validó; si falta, el asesor lo escribe desde la etiqueta y queda marcado.
- `sag.js` (lógica, también en Node) y `sag-ui.js` (pantalla). Cada paso es una capa append-only en `revisiones` con `tipo` y huella: no requiere cambios en la base.
- Pruebas: `node pruebas/sag.cjs` (29/29) y `node pruebas/sag-e2e.cjs` (18/18, servidor simulado).

## /medir/ · Medir por puntos y Regué (NG-FP-5)
App aparte en `medir/` (su propio service worker, base local y sesión): puntos fijos, 3 profundidades, agua disponible con semáforo, último riego y botón «Regué» para el regador. Lee FitoPocket por Bluetooth web (Chrome en Android) con el protocolo del firmware vigente, o una sonda simulada.
- Requiere en Supabase la migración `06_medir_por_puntos.sql` y en PowerSync los Sync Streams `07_sync_streams_medir.yaml` (en la documentación del proyecto).
- Adaptador: `medir/ps/` (compilado) y `medir/fuente/` (fuente; `npx vite build`). Prueba local: `node medir/pruebas/e2e.cjs http://localhost:8099/medir/` (12/12, adaptador falso con `?prueba`).
