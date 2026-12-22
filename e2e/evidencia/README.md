# Evidencia de pruebas

Recorre en navegadores reales todos los flujos de cada rol y guarda una captura de pantalla por paso. Las pruebas que no tienen pantalla (seguridad, carga) muestran en una página lo que se envió, lo que respondió la API y lo que se midió, para que también quede captura. Al final arma un documento por tema (HTML y PDF) y un índice con el resumen, los hallazgos y lo que todavía no se puede probar.

| Script | Documento | Qué cubre |
|---|---|---|
| `00-arranque.mjs` | Primer arranque | Asistente de configuración inicial sobre una base vacía |
| `01-publico.mjs` | Público y acceso | Todas las pantallas públicas en escritorio y celular, calendario, modo oscuro, contraseña incorrecta, código por WhatsApp, recuperar contraseña, rutas protegidas |
| `02-admin.mjs` | Administrador | Nueva liga, nueva temporada, liguilla en curso, ajustes de puntos, usuarios e invitaciones, equipos, disciplina, pagos, bitácora, configuración, sedes, reprogramar con choque, corregir y suspender |
| `03-capturista.mjs` | Capturista | Invitación del admin, registro con código, captura de un partido completo, permisos |
| `04-arbitro.mjs` | Árbitro | Partido en vivo con tiempo real, deshacer, penales, captura rápida, no presentación, todos los eventos (penal, autogol, cambio, azul, roja), suspensión por roja, permisos |
| `05-dt.mjs` | Director técnico | Selector de equipos, plantel, capitán, invitar y agregar jugadores, regla de un equipo por liga, baja, formación y alineación, pagos, permisos |
| `06-jugador.mjs` | Jugador | Registro con foto, validación del admin, ficha y credencial, perfil, foto, modo oscuro, avisos, permisos, contraseña |
| `07-delegado.mjs` | Delegado | Invitación, registro, gestión del equipo y permisos |
| `08-admin-temporadas.mjs` | Administrador (se agrega) | Liguilla al mejor de 3 hasta el campeón, cierre de temporada, cancelar, reprogramar suspendido, cambiar árbitro, reglas, DT de un equipo, validar desde el plantel, sedes con fotos y canchas |
| `09-multirol.mjs` | Jugador (se agrega) | Cuenta con dos roles: cambiar entre jugador y DT |
| `10-seguridad.mjs` | Seguridad | Encabezados, cookies, contraseñas en argon2id, 401 sin sesión, matriz de 403 por rol, CSRF, inyección SQL, XSS, archivos falsos, validación, bloqueo de cuenta y límite por IP |
| `11-navegadores.mjs` | Otros navegadores | Safari (WebKit, iPhone) y Firefox |
| `12-carga.mjs` | Carga y tiempo real | 25, 50 y 100 usuarios leyendo a la vez (API y front) y 300 pantallas conectadas al tiempo real |
| `13-celular.mjs` | Diseño en celular | Cada pantalla de cada rol a 390 px, sin desborde horizontal |

Cada paso marca **FUNCIONA** o **FALLA**. Un paso falla si su comprobación no se cumple, si hay errores en la consola o si la API responde con error sin que el paso lo esperara. Los hallazgos se registran como falla y el flujo sigue (`{ continuar: true }`). Los pasos que dicen "Preparación (API)" arman el escenario (p. ej. terminar una fase regular) sin pantalla.

## Requisitos

- Docker con la base de desarrollo (`pnpm db:up`).
- El front corriendo en :3000 (`cd apps/web && pnpm dev`) y el puerto 4000 libre: el script levanta la API.
- Google Chrome instalado, y los motores de Safari y Firefox para Playwright: `cd e2e/evidencia && npm install && npx playwright-core install webkit firefox`.

## Correr

```bash
cd e2e/evidencia
./correr-todo.sh     # todo desde cero (unos 25 min)
npm run reporte      # solo vuelve a armar los documentos
```

`correr-todo.sh` borra y vuelve a crear solo las bases `Football-TKT-arranque` (vacía, para el primer arranque) y `Football-TKT-pruebas` (con el seed de Las TKT del día); la base `Football-TKT` no se toca. Los scripts modifican datos y capturan los partidos de hoy, así que cada corrida empieza con el seed recién cargado.

Resultados en `salida/`:

- `INDICE.html`: resumen, hallazgos y lo que aún no se puede probar.
- `Evidencia-NN-<Tema>.pdf`: un solo archivo por documento, con las capturas incrustadas.
- `Evidencia-NN-<Tema>.html` y `<carpeta>/*.jpg`: la misma evidencia para verla en el navegador.
