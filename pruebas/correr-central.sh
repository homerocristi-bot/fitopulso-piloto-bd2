#!/bin/sh
# Prueba de punta a punta de las pantallas del asesor (NG-INT-3). Requiere el núcleo local montado (montar.sh) en el puerto $1.
pkill -f mock-nucleo.mjs 2>/dev/null; pkill -f "pruebas/mock.mjs" 2>/dev/null; pkill -f "http.server 8090" 2>/dev/null; sleep 0.5
set -e; D=$(cd "$(dirname "$0")/.." && pwd); T=$(mktemp -d)
cp -r "$D"/. "$T"/; cp "$D/pruebas/fake-ps.js" "$T/ps/fp-powersync.js"
node "$D/pruebas/mock.mjs" >/dev/null 2>&1 & M1=$!
node "$D/pruebas/mock-nucleo.mjs" "$1" >/dev/null 2>&1 & M2=$!
(cd "$T" && python3 -m http.server 8090 >/dev/null 2>&1) & M3=$!
sleep 1.5; node "${PRUEBA:-$D/pruebas/central.cjs}"; R=$?
kill $M1 $M2 $M3 2>/dev/null; rm -rf "$T"; exit $R
