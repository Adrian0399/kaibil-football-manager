// Arma los documentos de evidencia: un HTML y un PDF por rol, y un índice con el resumen y los hallazgos.
import { execSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { browser, OUT } from "./lib.mjs"

const ROLES = ["arranque", "publico", "admin", "capturista", "arbitro", "dt", "delegado", "jugador", "celular", "seguridad", "navegadores", "carga"]
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
const git = (cmd) => {
  try {
    return execSync(cmd, { cwd: new URL(".", import.meta.url).pathname }).toString().trim()
  } catch {
    return ""
  }
}
const commit = `${git("git rev-parse --abbrev-ref HEAD")} @ ${git("git rev-parse --short HEAD")}`
const fecha = (iso) => new Date(iso).toLocaleString("es-MX", { timeZone: "America/Monterrey", dateStyle: "long", timeStyle: "short" })

const docs = ROLES.filter((r) => existsSync(`${OUT}/${r}/evidencia.json`)).map((r, i) => ({ n: i + 1, ...JSON.parse(readFileSync(`${OUT}/${r}/evidencia.json`, "utf8")) }))
const stats = (d) => {
  const pasos = d.flujos.flatMap((f) => f.pasos)
  return { flujos: d.flujos.length, pasos: pasos.length, ok: pasos.filter((x) => x.estado === "ok").length, fallas: pasos.filter((x) => x.estado !== "ok").length, capturas: pasos.filter((x) => x.img).length }
}
const fileOf = (d) => `Evidencia-${String(d.n).padStart(2, "0")}-${d.titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-")}`

const CSS = `
@page { size: Letter; margin: 14mm 12mm; }
* { box-sizing: border-box; }
body { font: 13px/1.45 -apple-system, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 0 auto; max-width: 1100px; padding: 24px; }
h1 { font-size: 28px; margin: 0 0 4px; } h2 { font-size: 19px; margin: 0 0 4px; } h3 { font-size: 14px; margin: 0; }
.muted { color: #6b7280; } .small { font-size: 11.5px; }
.brand { display: inline-block; background: #d7182a; color: #fff; font-weight: 800; border-radius: 6px; padding: 2px 8px; margin-bottom: 10px; }
.meta { display: grid; grid-template-columns: max-content 1fr; gap: 3px 14px; margin: 14px 0; }
.meta b { color: #374151; }
.kpis { display: flex; gap: 10px; margin: 16px 0; flex-wrap: wrap; }
.kpi { border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px 14px; min-width: 110px; }
.kpi strong { display: block; font-size: 22px; }
.ok { color: #047857; } .falla { color: #b91c1c; } .paso.ok { color: inherit; }
.badge { display: inline-block; border-radius: 999px; padding: 1px 9px; font-size: 11px; font-weight: 700; color: #fff; vertical-align: middle; }
.badge.ok { background: #059669; color: #fff; } .badge.falla { background: #dc2626; color: #fff; }
table { border-collapse: collapse; width: 100%; margin: 8px 0 18px; }
td, th { border-bottom: 1px solid #e5e7eb; padding: 5px 6px; text-align: left; vertical-align: top; }
th { font-size: 11px; text-transform: uppercase; color: #6b7280; }
.flujo { break-before: page; padding-top: 4px; }
.flujo-h { border-left: 5px solid #d7182a; padding-left: 10px; margin-bottom: 12px; }
.paso { break-inside: avoid; border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px 12px; margin: 0 0 12px; }
.paso.falla { border-color: #fca5a5; background: #fef2f2; }
.paso-h { display: flex; gap: 8px; align-items: baseline; justify-content: space-between; }
.detalle { margin: 4px 0 0; } .errores { margin: 4px 0 0; color: #b91c1c; font-family: ui-monospace, monospace; font-size: 11px; }
.url { font-family: ui-monospace, monospace; font-size: 10.5px; color: #6b7280; word-break: break-all; }
.shot { margin-top: 8px; text-align: center; }
.shot img { max-width: 100%; max-height: 205mm; border: 1px solid #d1d5db; border-radius: 6px; }
.shot.cel img { max-width: 300px; }
.hallazgo { border-left: 4px solid #dc2626; background: #fef2f2; padding: 8px 12px; margin: 0 0 8px; border-radius: 0 8px 8px 0; break-inside: avoid; }
a { color: #b91c1c; }
@media print { body { padding: 0; max-width: none; } .noprint { display: none; } }
`

function rolHTML(d, embed) {
  const s = stats(d)
  const fails = d.flujos.flatMap((f, i) => f.pasos.filter((x) => x.estado !== "ok").map((x) => ({ f, i, x })))
  const img = (x) => (embed ? `data:image/jpeg;base64,${readFileSync(`${OUT}/${d.id}/${x.img}`).toString("base64")}` : `${d.id}/${x.img}`)
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(fileOf(d))}</title><style>${CSS}</style></head><body>
<span class="brand">KaibilFootball · Las TKT</span>
<h1>Evidencia de pruebas: ${esc(d.titulo)}</h1>
<div class="meta">
<b>Fecha</b><span>${esc(fecha(d.inicio))}</span>
<b>Cuenta</b><span>${esc(d.cuenta)}</span>
<b>Dispositivo</b><span>${esc(d.dispositivo)}</span>
<b>Entorno</b><span>Desarrollo local (http://localhost:3000), base de pruebas con el seed de Las TKT, Google Chrome. Código: ${esc(commit)}</span>
<b>Método</b><span>Cada paso se ejecuta en un navegador real y se revisan los errores de consola y las respuestas fallidas de la API. Al final de cada paso se toma una captura de la pantalla.</span>
</div>
<div class="kpis">
<div class="kpi"><strong>${s.flujos}</strong>flujos</div>
<div class="kpi"><strong>${s.pasos}</strong>pasos</div>
<div class="kpi"><strong class="ok">${s.ok}</strong>funcionan</div>
<div class="kpi"><strong class="${s.fallas ? "falla" : "ok"}">${s.fallas}</strong>con falla</div>
<div class="kpi"><strong>${s.capturas}</strong>capturas</div>
</div>
${fails.length ? `<h2>Hallazgos</h2>${fails.map(({ f, i, x }) => `<div class="hallazgo"><b>Flujo ${i + 1}, paso ${x.n}:</b> ${esc(f.nombre)} › ${esc(x.titulo)}<br><span class="small">${esc(x.detalle)}${x.errores.length ? `<br>${esc(x.errores.join(" · "))}` : ""}</span></div>`).join("")}` : `<p class="ok"><b>Todos los pasos funcionan.</b></p>`}
<h2>Índice de flujos</h2>
<table><tr><th>#</th><th>Flujo</th><th>Pasos</th><th>Resultado</th></tr>
${d.flujos.map((f, i) => `<tr><td>${i + 1}</td><td><a href="#f${i + 1}">${esc(f.nombre)}</a></td><td>${f.pasos.length}</td><td>${f.pasos.every((x) => x.estado === "ok") ? '<span class="badge ok">FUNCIONA</span>' : `<span class="badge falla">${f.pasos.filter((x) => x.estado !== "ok").length} FALLA</span>`}${f.incompleto ? ' <span class="small muted">(se detuvo)</span>' : ""}</td></tr>`).join("")}
</table>
${d.flujos
  .map(
    (f, i) => `<section class="flujo" id="f${i + 1}"><div class="flujo-h"><h2>${i + 1}. ${esc(f.nombre)}</h2>${f.descripcion ? `<p class="muted">${esc(f.descripcion)}</p>` : ""}</div>
${f.pasos
  .map(
    (x) => `<div class="paso ${x.estado}"><div class="paso-h"><h3>Paso ${x.n}. ${esc(x.titulo)}</h3><span class="badge ${x.estado}">${x.estado === "ok" ? "FUNCIONA" : "FALLA"}</span></div>
${x.detalle ? `<p class="detalle">${esc(x.detalle)}</p>` : ""}${x.errores.length ? `<p class="errores">${esc(x.errores.join(" · "))}</p>` : ""}${x.url ? `<div class="url">${esc(x.url)}</div>` : ""}
${x.img ? `<div class="shot ${/Celular/.test(d.dispositivo) && !/^Escritorio/.test(d.dispositivo) ? "cel" : ""}"><img src="${img(x)}" alt="${esc(x.titulo)}"></div>` : ""}</div>`,
  )
  .join("")}</section>`,
  )
  .join("")}
</body></html>`
}

const b = await browser()
const ctx = await b.newContext()
const page = await ctx.newPage()
for (const d of docs) {
  const name = fileOf(d)
  writeFileSync(`${OUT}/${name}.html`, rolHTML(d, false))
  // El PDF lleva las imágenes incrustadas para que sea un solo archivo
  const tmp = `${OUT}/.${name}.pdf.html`
  writeFileSync(tmp, rolHTML(d, true))
  await page.goto(`file://${tmp}`, { waitUntil: "load" })
  await page.pdf({ path: `${OUT}/${name}.pdf`, format: "Letter", printBackground: true, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: `<div style="font-size:8px;width:100%;text-align:center;color:#6b7280">KaibilFootball · Evidencia: ${esc(d.titulo)} · <span class="pageNumber"></span>/<span class="totalPages"></span></div>`, margin: { top: "12mm", bottom: "14mm", left: "10mm", right: "10mm" } })
  execSync(`rm -f "${tmp}"`)
  const s = stats(d)
  console.log(`${name}.pdf: ${s.flujos} flujos, ${s.pasos} pasos, ${s.ok} bien, ${s.fallas} con falla`)
}

// Índice
const all = docs.map((d) => ({ d, s: stats(d) }))
const tot = all.reduce((a, { s }) => ({ flujos: a.flujos + s.flujos, pasos: a.pasos + s.pasos, ok: a.ok + s.ok, fallas: a.fallas + s.fallas, capturas: a.capturas + s.capturas }), { flujos: 0, pasos: 0, ok: 0, fallas: 0, capturas: 0 })
const hall = docs.flatMap((d) => d.flujos.flatMap((f) => f.pasos.filter((x) => x.estado !== "ok").map((x) => ({ d, f, x }))))
writeFileSync(
  `${OUT}/INDICE.html`,
  `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Evidencia de pruebas KaibilFootball</title><style>${CSS}</style></head><body>
<span class="brand">KaibilFootball · Las TKT</span><h1>Evidencia de pruebas por rol</h1>
<p class="muted">${esc(fecha(docs[0]?.inicio ?? new Date().toISOString()))} · ${esc(commit)} · Chrome real, base de pruebas con el seed de Las TKT</p>
<div class="kpis"><div class="kpi"><strong>${docs.length}</strong>documentos</div><div class="kpi"><strong>${tot.flujos}</strong>flujos</div><div class="kpi"><strong>${tot.pasos}</strong>pasos</div><div class="kpi"><strong class="ok">${tot.ok}</strong>funcionan</div><div class="kpi"><strong class="${tot.fallas ? "falla" : "ok"}">${tot.fallas}</strong>con falla</div><div class="kpi"><strong>${tot.capturas}</strong>capturas</div></div>
<table><tr><th>Rol</th><th>Cuenta</th><th>Flujos</th><th>Pasos</th><th>Bien</th><th>Falla</th><th>Documento</th></tr>
${all.map(({ d, s }) => `<tr><td><b>${esc(d.titulo)}</b><br><span class="small muted">${esc(d.dispositivo)}</span></td><td class="small">${esc(d.cuenta)}</td><td>${s.flujos}</td><td>${s.pasos}</td><td class="ok">${s.ok}</td><td class="${s.fallas ? "falla" : ""}">${s.fallas}</td><td><a href="${fileOf(d)}.pdf">PDF</a> · <a href="${fileOf(d)}.html">HTML</a></td></tr>`).join("")}
</table>
<h2>Hallazgos</h2>
${hall.length ? hall.map(({ d, f, x }) => `<div class="hallazgo"><b>${esc(d.titulo)}</b> › ${esc(f.nombre)} › ${esc(x.titulo)}<br><span class="small">${esc(x.detalle)}${x.errores.length ? ` · ${esc(x.errores.join(" · "))}` : ""}</span></div>`).join("") : '<p class="ok">Sin hallazgos.</p>'}
<h2>Lo que no se puede probar todavía</h2>
<table><tr><th>Qué</th><th>Por qué</th></tr>
${[
  ["Envío real de códigos y avisos por WhatsApp y correo", "No existe: DevMessenger solo los escribe en el log de la API (las pruebas leen el código de ahí)"],
  ["Firma del capitán en la cédula", "No existe en la app (ver hallazgo del árbitro)"],
  ["Captura sin señal (modo offline del árbitro)", "No existe todavía; la API ya evita duplicados con syncId"],
  ["HTTPS, HSTS, CSP y ocultar /laboratorio y /catalogo", "Dependen del despliegue de producción (Caddy y next build), que aún no existe"],
  ["Teléfonos físicos (iPhone, Android)", "Se emularon: Safari con el motor WebKit y Chrome como celular de 390 px"],
  ["Capacidad real en producción", "La carga se midió en esta Mac en modo desarrollo: sirve para comparar, no como límite del servidor"],
  ["Pagos en línea, recordatorios y QR en el pase de lista", "No existen todavía (ROADMAP fases 2 a 4)"],
].map(([a, c]) => `<tr><td>${esc(a)}</td><td class="small">${esc(c)}</td></tr>`).join("")}
</table>
</body></html>`,
)
console.log(`\nTotal: ${tot.flujos} flujos, ${tot.pasos} pasos, ${tot.ok} bien, ${tot.fallas} con falla, ${tot.capturas} capturas. Índice: ${OUT}/INDICE.html`)
await b.close()
