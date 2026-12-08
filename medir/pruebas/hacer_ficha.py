"""Genera una ficha de predio (formato fitopulso_ficha_predio_v1) con SHA-256 del contenido canónico.
Uso: python3 hacer_ficha.py entrada.json salida.json   (entrada: {empresa, predio, sectores, fuente})"""
import json, sys, hashlib
def canon(v):
    if isinstance(v, list): return "[" + ",".join(canon(x) for x in v) + "]"
    if isinstance(v, dict): return "{" + ",".join(json.dumps(k, ensure_ascii=False) + ":" + canon(v[k]) for k in sorted(v) if v[k] is not None or True) + "}"
    return json.dumps(v, ensure_ascii=False)
d = json.load(open(sys.argv[1], encoding="utf-8"))
f = {"formato": "fitopulso_ficha_predio_v1", "empresa": d["empresa"], "predio": d["predio"], "sectores": d["sectores"], "fuente": d.get("fuente")}
f["sha256"] = hashlib.sha256(canon(f).encode("utf-8")).hexdigest()
json.dump(f, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f["sha256"])
