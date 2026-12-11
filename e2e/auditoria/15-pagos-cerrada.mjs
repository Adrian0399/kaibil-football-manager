import { browser, drain, login, page, record, visit } from "./lib.mjs"
const b = await browser()
const p = await page(b)
await login(p, "adrian.olvera@lastkt.mx")
try {
  await visit(p, "/admin/pagos")
  await p.getByRole("radio", { name: /Liga lunes 2da fuerza.*\(cerrada\)/ }).click()
  await p.waitForTimeout(1500)
  const t = await p.locator("main").first().innerText()
  if (!/Cobrado/.test(t)) throw new Error("no cargó el resumen")
  const e = drain(p)
  record("Arreglos", "Pagos: se puede consultar una temporada cerrada", e.length ? "falla" : "ok", `${t.match(/Cobrado\s*\$[\d,]+/)?.[0]} ${t.match(/Al corriente\s*\d+\/\d+/)?.[0] ?? ""} ${e.join("; ")}`)
} catch (err) { record("Arreglos", "Pagos: se puede consultar una temporada cerrada", "falla", String(err).split("\n")[0]) }
await b.close()
