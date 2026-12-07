/* Lectura de FitoPocket por Bluetooth (Web Bluetooth). Protocolo del firmware vigente (FW04-B2, sin cambios):
   nombre «FitoPocket-TEST», un servicio y una característica con notificaciones de texto:
   «V,hum,ce,temp» en enteros (humedad ÷10 = %, CE ÷1000 = dS/m, temperatura ÷10 = °C), «N» sin respuesta de la sonda, «E,...» error. */
export const NOMBRE = "FitoPocket-TEST";
const SVC = "12345678-1234-5678-1234-56789abcdef0", CAR = "12345678-1234-5678-1234-56789abcdef1";
export function interpretar(txt) {
  if (txt.startsWith("V,")) {
    const p = txt.split(","); const h = parseInt(p[1], 10), c = parseInt(p[2], 10), t = parseInt(p[3], 10);
    if (p.length !== 4 || [h, c, t].some((x) => !Number.isFinite(x))) return { error: "Trama inválida" };
    return { hum_raw: h, ce_raw: c, temp_raw: t, hum: h / 10, ce: c / 1000, temp: t / 10 };
  }
  if (txt === "N") return { error: "La sonda no responde" };
  if (txt.startsWith("E,")) return { error: "Error de la sonda (" + txt.slice(2) + ")" };
  return { error: "Trama desconocida" };
}
export const disponible = () => !!(navigator.bluetooth && navigator.bluetooth.requestDevice);
export async function conectar(onLectura, onEstado) {
  if (!disponible()) throw new Error("Este navegador no tiene Bluetooth web. Abra la app en Chrome.");
  const dev = await navigator.bluetooth.requestDevice({ filters: [{ name: NOMBRE }], optionalServices: [SVC] });
  let vivo = true;
  async function enlazar() {
    onEstado("conectando");
    const srv = await dev.gatt.connect(); const ch = await (await srv.getPrimaryService(SVC)).getCharacteristic(CAR);
    ch.addEventListener("characteristicvaluechanged", (e) => onLectura(interpretar(new TextDecoder().decode(e.target.value))));
    await ch.startNotifications(); onEstado("conectado");
  }
  dev.addEventListener("gattserverdisconnected", async () => {
    if (!vivo) return; onEstado("reconectando");
    for (let i = 0; i < 6 && vivo; i++) { await new Promise((r) => setTimeout(r, 1500 * (i + 1))); try { await enlazar(); return; } catch (e) {} }
    onEstado("desconectado");
  });
  await enlazar();
  return { nombre: dev.name || NOMBRE, cerrar() { vivo = false; try { dev.gatt.disconnect(); } catch (e) {} } };
}
/* Sonda simulada: misma trama, cada 1 s, para probar sin el instrumento. */
export function simular(onLectura, onEstado, objetivo) {
  let buf = 0, fuera = false, ult = null;
  onEstado("conectado");
  const id = setInterval(() => {
    const o = objetivo(); if (!o) return;
    const clave = o.clave; if (clave !== ult) { ult = clave; buf = 0; }
    if (fuera) { onLectura(interpretar("V,0,0," + Math.round(o.t * 10))); return; }
    buf++; const k = Math.max(0, 1 - buf / 6), r = () => Math.random() - 0.5;
    const h = o.h + r() * (0.3 + 8 * k), c = o.ce + r() * (0.01 + 0.4 * k), t = o.t + r() * (0.1 + 1 * k);
    onLectura(interpretar(`V,${Math.round(h * 10)},${Math.round(c * 1000)},${Math.round(t * 10)}`));
  }, 1000);
  return { nombre: "sonda simulada", cerrar() { clearInterval(id); onEstado("desconectado"); }, sacar(v) { fuera = v; buf = 0; } };
}
