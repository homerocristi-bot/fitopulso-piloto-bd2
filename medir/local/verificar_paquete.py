"""NG-FP-7 · Verifica un respaldo de FitoPocket en terreno (fitopulso_ng_paquete_v1) sin modificarlo.
Uso: python3 verificar_paquete.py respaldo.json   → imprime resumen y sale con código 0 si está íntegro.
Recalcula el SHA-256 de cada registro (JSON canónico: claves ordenadas, sin espacios) y del contenido completo, y revisa reglas mínimas."""
import json, sys, hashlib
def canon(v):
    if isinstance(v, list): return "[" + ",".join(canon(x) for x in v) + "]"
    if isinstance(v, dict): return "{" + ",".join(json.dumps(k, ensure_ascii=False) + ":" + canon(v[k]) for k in sorted(v)) + "}"
    if isinstance(v, float) and v.is_integer(): return str(int(v))   # JSON.stringify(4.0) = "4"
    return json.dumps(v, ensure_ascii=False)
sha = lambda s: hashlib.sha256(s.encode("utf-8")).hexdigest()
raw = open(sys.argv[1], "rb").read(); p = json.loads(raw)
err = []
if p.get("formato") != "fitopulso_ng_paquete_v1": err.append("formato desconocido")
for k in ("lugares", "recursos", "hechos", "vinculos"):
    for r in p[k]:
        x = {a: b for a, b in r.items() if a != "sha256"}
        if r.get("sha256") != sha(canon(x)): err.append(f"{k}: registro alterado {r.get('id') or r.get('de')}")
cuerpo = {k: p[k] for k in ("lugares", "recursos", "hechos", "vinculos")}
if p.get("sha256_contenido") != sha(canon(cuerpo)): err.append("contenido completo alterado")
ids = [h["id"] for h in p["hechos"]]; L = {l["id"]: l for l in p["lugares"]}
if len(ids) != len(set(ids)): err.append("ids de hechos repetidos")
for h in p["hechos"]:
    if h["lugar_id"] not in L: err.append(f"hecho {h['id']} en lugar desconocido")
    if h["tipo"] == "medicion_suelo":
        d = h["datos"]
        if d.get("prof") not in (10, 20, 30) or not all(isinstance(d.get(c), int) for c in ("hum_raw", "ce_raw", "temp_raw")): err.append(f"medición {h['id']} incompleta")
        if L.get(h["lugar_id"], {}).get("nivel") != "punto": err.append(f"medición {h['id']} fuera de un punto")
print(f"archivo: {sys.argv[1]}  sha256 del archivo: {hashlib.sha256(raw).hexdigest()}")
print(f"creado: {p.get('creado_en')}  responsable: {p.get('origen', {}).get('responsable')}  predio: {p.get('ficha', {}).get('predio', {}).get('nombre')}")
print("registros:", {k: len(p[k]) for k in ('lugares', 'recursos', 'hechos', 'vinculos')}, " mediciones:", sum(h['tipo'] == 'medicion_suelo' for h in p['hechos']))
print("RESULTADO:", "ÍNTEGRO" if not err else "CON PROBLEMAS"); [print("  -", e) for e in err[:20]]
sys.exit(1 if err else 0)
