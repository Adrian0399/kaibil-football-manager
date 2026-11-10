// Empaqueta la API en dist/main.js. Los paquetes del monorepo (@kaibil/*) van dentro; el resto de dependencias se instala aparte.
import { build } from "esbuild"
import { cpSync, rmSync } from "node:fs"

rmSync("dist", { recursive: true, force: true })
await build({
  entryPoints: ["src/main.ts"],
  outfile: "dist/main.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  // Los decoradores de Nest necesitan el modo "experimental" de TypeScript
  tsconfig: "tsconfig.json",
  plugins: [
    {
      name: "externos",
      setup(b) {
        b.onResolve({ filter: /^[^./]/ }, (args) => (args.path.startsWith("@kaibil/") ? undefined : { path: args.path, external: true }))
      },
    },
  ],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
})
cpSync("../../packages/db/migrations", "dist/migrations", { recursive: true })
console.log("dist/main.js listo")
