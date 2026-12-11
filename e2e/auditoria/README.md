# Auditoría en navegador

Recorre la app como lo harían el público, el administrador, el árbitro, el DT y el jugador, en un Chrome real (escritorio y celular). Por cada paso anota bien / aviso / falla, los errores de consola y las respuestas fallidas de la API, y guarda capturas.

Es la base de la suite e2e: hoy son scripts sueltos sobre los datos del seed, todavía no corren en CI.

## Requisitos

- Instancia de desarrollo levantada (`pnpm dev`) con una base recién cargada con `pnpm --filter @kaibil/api seed:tkt` el mismo día. Los scripts modifican datos (capturan partidos, sanciones, pagos).
- Google Chrome instalado (`CHROME_PATH` para otra ruta).
- El log de la API en `API_LOG` (por defecto `salida/api.log`) para leer los códigos de WhatsApp y recuperación. Por ejemplo: `pnpm --filter @kaibil/api dev > e2e/auditoria/salida/api.log`.

## Correr

```bash
cd e2e/auditoria
npm install
npm run auditoria        # todos en orden; o un script suelto: node 07-arbitro.mjs
```

Resultados en `salida/results.jsonl` y capturas en `salida/*.png`. El checklist con el último resultado está en `CHECKLIST.md` en la raíz.
