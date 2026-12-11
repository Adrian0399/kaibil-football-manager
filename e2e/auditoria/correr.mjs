// Corre la auditoría completa en orden y resume results.jsonl.
import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { OUT } from "./lib.mjs"

rmSync(`${OUT}/results.jsonl`, { force: true })
const scripts = readdirSync(new URL(".", import.meta.url)).filter((f) => /^\d\d-.*\.mjs$/.test(f)).sort()
for (const s of scripts) {
  console.log(`\n== ${s}`)
  spawnSync(process.execPath, [new URL(s, import.meta.url).pathname], { stdio: "inherit" })
}
if (!existsSync(`${OUT}/results.jsonl`)) process.exit(1)
const rows = readFileSync(`${OUT}/results.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l))
const count = (s) => rows.filter((r) => r.status === s).length
console.log(`\nResumen: ${count("ok")} bien, ${count("aviso")} avisos, ${count("falla")} fallas. Detalle y capturas en ${OUT}`)
for (const r of rows.filter((x) => x.status !== "ok")) console.log(`  ${r.status.toUpperCase()} [${r.area}] ${r.check}: ${r.detail}`)
process.exit(count("falla") ? 1 : 0)
