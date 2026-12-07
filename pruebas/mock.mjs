// servidor simulado con la misma semántica que guardar_registro (permisos, original inmutable, fusión de capas)
import http from "node:http"; import crypto from "node:crypto";
const U = { "ana": { uid: "u-ana-0001", m: { "org-a": "asesor" } }, "tito": { uid: "u-tito-001", m: { "org-a": "lector" } }, "beto": { uid: "u-beto-001", m: { "org-b": "asesor" } } };
const byUid = (id) => Object.values(U).find((u) => u.uid === id);
const regs = {}, capas = {}, orig = {};
const send = (res, c, o) => { res.writeHead(c, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }); res.end(JSON.stringify(o)); };
http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, {});
  const u = new URL(req.url, "http://x"); const p = u.pathname.split("/").filter(Boolean); const user = byUid(req.headers["x-user"]);
  const body = await new Promise((r) => { const b = []; req.on("data", (c) => b.push(c)); req.on("end", () => r(Buffer.concat(b))); });
  if (p[0] === "salud") return send(res, 200, { ok: true });
  if (p[0] === "login") { const x = U[JSON.parse(body).email.split(".")[0]]; return x ? send(res, 200, { uid: x.uid }) : send(res, 401, { error: "credenciales" }); }
  if (p[0] === "revocar") { delete U[u.searchParams.get("u")].m["org-a"]; return send(res, 200, { ok: true }); }
  if (p[0] === "estado") return send(res, 200, { regs: Object.keys(regs).length, capas: Object.keys(capas).length });
  if (!user) return send(res, 401, { error: "sin sesión" });
  const org = p[1]; const rol = user.m[org];
  if (p[0] === "acceso") return send(res, 200, { miembro: !!rol, rol: rol || null });
  if (!rol) return send(res, 403, { error: "42501 FP_PERMISO" });
  if (p[0] === "orig") {
    const k = org + "/" + p[2];
    if (req.method === "HEAD") { res.writeHead(orig[k] ? 200 : 404, { "access-control-allow-origin": "*" }); return res.end(); }
    if (req.method === "PUT") { orig[k] = body; return send(res, 200, { sha256: crypto.createHash("sha256").update(body).digest("hex") }); }
    if (!orig[k]) return send(res, 404, {}); res.writeHead(200, { "access-control-allow-origin": "*" }); return res.end(orig[k]);
  }
  if (p[0] === "guardar") {
    if (rol !== "asesor") return send(res, 403, { error: "42501 FP_PERMISO: sin permiso de escritura en " + org });
    const r = JSON.parse(body); let ex = regs[r.id];
    if (ex && JSON.stringify(ex.original) !== JSON.stringify(r.original)) return send(res, 409, { error: "FP_INMUTABLE" });
    if (!ex) ex = regs[r.id] = { id: r.id, org, original: r.original, doc: r, rev: r.rev };
    let nuevas = 0, enviadas = 0;
    for (const campo of ["transcripciones", "lecturas", "revisiones"]) for (const c of r[campo] || []) {
      enviadas++; const id = crypto.createHash("md5").update(r.id + "|" + campo + "|" + (c.creado || "") + "|" + (c.sha256 || c.motor || c.autor || "")).digest("hex");
      if (!capas[id]) { capas[id] = { registro_id: r.id, campo, capa: c, creado: c.creado }; nuevas++; }
    }
    const total = Object.values(capas).filter((c) => c.registro_id === r.id).length;
    let rv = Math.max(ex.rev, r.rev); if (nuevas > 0 && total > enviadas) rv++;
    if (r.rev >= ex.rev) ex.doc = r; ex.rev = rv;
    return send(res, 200, { id: r.id, rev: rv });
  }
  if (p[0] === "registros") {
    const out = Object.values(regs).filter((r) => r.org === org).map((r) => {
      const { transcripciones, lecturas, revisiones, sync, ...doc } = r.doc; const x = { ...doc, id: r.id, rev: r.rev, original: r.original, transcripciones: [], lecturas: [], revisiones: [] };
      for (const c of Object.values(capas).sort((a, b) => (a.creado || "").localeCompare(b.creado || ""))) if (c.registro_id === r.id) x[c.campo].push(c.capa);
      return x;
    });
    return send(res, 200, out);
  }
  send(res, 404, {});
}).listen(8091);
