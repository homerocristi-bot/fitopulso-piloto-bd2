# FitoPulso · PILOTO BD-2 (copia de prueba, datos sintéticos)

Copia aislada de la PWA de captura (v2026.12.04-3) conectada al proyecto piloto Supabase + PowerSync (`fitopulso-ng-piloto`).
**Sólo datos sintéticos.** No es la app publicada: usa su propia base local (`fitopulso-piloto-bd2`) y su propia caché, para no tocar lo capturado con la app oficial.

- Cambios respecto de la app: dirección `powersync:<org>` en `sync.js`, inicio de sesión de prueba y reintento periódico (`piloto.js`), nombres propios de base local y caché, aviso de piloto.
- Adaptador Supabase + PowerSync: `ps/` (compilado) y `fuente-adaptador/` (fuente; `npx vite build`).
- La clave incluida es la **publicable** del proyecto (no secreta). La seguridad la dan RLS y la verificación SHA-256 en el servidor.
- Origen de la decisión: NG-BD-2 en el buzón del proyecto.
