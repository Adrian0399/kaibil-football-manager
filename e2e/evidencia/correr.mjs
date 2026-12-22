// Corre todos los roles en orden (los datos que crea uno los usa el siguiente) y arma los documentos.
// 00-arranque necesita una base vacía y lo corre correr-todo.sh aparte.
import { spawnSync } from "node:child_process"
import { readdirSync, rmSync } from "node:fs"
import { OUT } from "./lib.mjs"

rmSync(`${OUT}/compartido.json`, { force: true })
const scripts = readdirSync(new URL(".", import.meta.url)).filter((f) => /^\d\d-.*\.mjs$/.test(f) && !f.startsWith("00-")).sort()
for (const s of scripts) {
  console.log(`\n== ${s}`)
  spawnSync(process.execPath, [new URL(s, import.meta.url).pathname], { stdio: "inherit" })
}
spawnSync(process.execPath, [new URL("reporte.mjs", import.meta.url).pathname], { stdio: "inherit" })
