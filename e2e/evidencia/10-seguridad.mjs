// Seguridad: encabezados, cookies, contraseñas, permisos por rol, CSRF, archivos, inyección y límites de intentos.
import { execSync } from "node:child_process"
import { api, apiLogin, browser, CELULAR, ESCRITORIO, esperar, evidencia, ir, login, mostrar, pagina, verificar, WEB } from "./lib.mjs"

const ev = evidencia("seguridad", { titulo: "Seguridad", cuenta: "Cuentas de cada rol del seed y las creadas en la prueba", dispositivo: "Peticiones directas a la API y Chrome" })
const b = await browser()
const p = await pagina(b, ESCRITORIO)
const todo = (filas) => filas.every((f) => f[2] !== false)

await ev.flujo("Encabezados y cookies", p, async (paso) => {
  await paso("Encabezados de seguridad en las páginas", async () => {
    const r = await fetch(`${WEB}/`)
    const h = (k) => r.headers.get(k) ?? "(falta)"
    const filas = [
      ["X-Frame-Options", h("x-frame-options"), h("x-frame-options") === "DENY"],
      ["X-Content-Type-Options", h("x-content-type-options"), h("x-content-type-options") === "nosniff"],
      ["Referrer-Policy", h("referrer-policy"), h("referrer-policy") !== "(falta)"],
      ["Permissions-Policy", h("permissions-policy"), h("permissions-policy") !== "(falta)"],
      ["Strict-Transport-Security / CSP", "Van en Caddy con HTTPS (aún no hay despliegue)", undefined],
    ]
    await mostrar(p, "GET / — encabezados de respuesta", filas)
    verificar(todo(filas), "falta un encabezado")
  })
  await paso("Cookies de sesión: HttpOnly y SameSite (el navegador no las puede leer)", async () => {
    const r = await api("/auth/login", { method: "POST", body: { identifier: "adrian.olvera@lastkt.mx", password: "demo1234" } })
    const filas = r.cookies.map((c) => {
      const [kv, ...attrs] = c.split(";").map((x) => x.trim())
      const a = attrs.join("; ")
      return [kv.split("=")[0], a, /HttpOnly/i.test(a) && /SameSite/i.test(a)]
    })
    filas.push(["Secure", "Desactivado en desarrollo (COOKIE_SECURE=false); con HTTPS se activa", undefined])
    await mostrar(p, "POST /auth/login — Set-Cookie", filas)
    verificar(filas.length > 1 && todo(filas), "una cookie no es HttpOnly/SameSite")
  })
  await paso("Contraseñas guardadas con argon2id (nunca en texto)", async () => {
    const out = execSync(`docker exec kaibil-dev-db-1 psql -U kaibil -d ${process.env.PRUEBAS_DB ?? "Football-TKT-pruebas"} -tAc "select email, left(password_hash, 30) from users order by created_at limit 4"`).toString().trim()
    const filas = out.split("\n").map((l) => {
      const [email, hash] = l.split("|")
      return [email, `${hash}…`, hash.startsWith("$argon2id$")]
    })
    await mostrar(p, "Base de datos: users.password_hash", filas)
    verificar(todo(filas), "hay contraseñas sin argon2id")
  })
})

const cuentas = [
  ["Jugador", "luis.angel@lastkt.mx", "demo1234"],
  ["DT", "jorge.medina@lastkt.mx", "demo1234"],
  ["Árbitro", "carlos.ruiz@lastkt.mx", "demo1234"],
  ["Capturista", "paola.rangel@lastkt.mx", "Capturista2026"],
  ["Delegado", "rosa.delgado@lastkt.mx", "Delegada2026"],
]
await ev.flujo("Permisos por rol en la API", p, async (paso) => {
  await paso("Sin sesión, la API privada responde 401", async () => {
    const filas = []
    for (const path of ["/auth/me", "/users", "/notifications", "/audit", "/invites"]) {
      const r = await api(path)
      filas.push([`GET ${path}`, String(r.status), r.status === 401])
    }
    await mostrar(p, "Peticiones sin cookie de sesión", filas)
    verificar(todo(filas), "un endpoint privado responde sin sesión")
  })
  await paso("Cada rol recibe 403 en acciones de administrador", async () => {
    const filas = []
    const acciones = [
      ["GET /users", (c) => api("/users", { cookie: c })],
      ["GET /audit", (c) => api("/audit", { cookie: c })],
      ["PATCH /instance", (c) => api("/instance", { method: "PATCH", cookie: c, body: { contactPhone: "8180000000" } })],
      ["POST /invites (admin)", (c) => api("/invites", { method: "POST", cookie: c, body: { name: "Intruso Admin", contact: "8120000000", role: "admin" } })],
    ]
    for (const [rol, email, pass] of cuentas) {
      const c = await apiLogin(email, pass)
      for (const [label, fn] of acciones) {
        const r = await fn(c)
        filas.push([`${rol}: ${label}`, String(r.status), r.status === 403])
      }
    }
    await mostrar(p, "Matriz de permisos: acciones de administrador con la sesión de cada rol", filas, "Se espera 403 (prohibido) en todas")
    verificar(todo(filas), "un rol pudo hacer algo de administrador")
  })
  await paso("Un jugador no puede capturar partidos ni editar equipos", async () => {
    const c = await apiLogin("luis.angel@lastkt.mx")
    const m = (await api("/matches?status=programado")).body[0]
    const team = (await api(`/seasons/${m.seasonId}`)).body.teams[0].teamId
    const filas = [
      ["POST /matches/:id/start", String((await api(`/matches/${m.id}/start`, { method: "POST", cookie: c, body: { period: "1T" } })).status)],
      ["POST /matches/:id/quick-result", String((await api(`/matches/${m.id}/quick-result`, { method: "POST", cookie: c, body: { events: [] } })).status)],
      ["PATCH /teams/:id", String((await api(`/teams/${team}`, { method: "PATCH", cookie: c, body: { name: "Equipo Cambiado" } })).status)],
    ].map(([k, v]) => [k, v, v === "403"])
    await mostrar(p, "Sesión de jugador contra acciones de árbitro y DT", filas)
    verificar(todo(filas), "el jugador pudo hacerlo")
  })
})

await ev.flujo("Ataques comunes", p, async (paso) => {
  await paso("Petición desde otro sitio (CSRF): 403", async () => {
    const r = await fetch(`${WEB}/api/auth/login`, { method: "POST", headers: { origin: "https://sitio-malo.example", "content-type": "application/json" }, body: JSON.stringify({ identifier: "x@x.mx", password: "x" }) })
    const filas = [["POST /auth/login con Origin: https://sitio-malo.example", String(r.status), r.status === 403]]
    await mostrar(p, "Protección CSRF por origen", filas)
    verificar(todo(filas), "aceptó una petición de otro sitio")
  })
  await paso("Inyección SQL en la búsqueda: se trata como texto", async () => {
    const c = await apiLogin("adrian.olvera@lastkt.mx")
    // Sin dígitos: la búsqueda también compara los dígitos del texto contra los teléfonos
    const q = "zzz' OR 'a'='a' --"
    const r = await api(`/users?q=${encodeURIComponent(q)}`, { cookie: c })
    const filas = [["GET /users?q=" + q, `${r.status}, ${r.body?.items?.length ?? "?"} resultados`, r.status === 200 && r.body.items.length === 0]]
    await mostrar(p, "Inyección SQL", filas, "Las consultas usan parámetros: el texto no cambia la consulta")
    verificar(todo(filas), "la búsqueda devolvió datos con la inyección")
  })
  await paso("Código en un nombre (XSS): se muestra como texto y no se ejecuta", async () => {
    const m = await pagina(b, CELULAR)
    let ejecutado = false
    m.on("dialog", () => (ejecutado = true))
    await login(m, "rosa.delgado@lastkt.mx", "Delegada2026")
    const payload = `<img src=x onerror=alert(1)>Rosa`
    const st = await m.evaluate((name) => fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) }).then((r) => r.status), payload)
    await ir(m, "/perfil")
    await ir(m, "/inicio")
    await m.waitForTimeout(1000)
    await ir(m, "/perfil")
    const shown = await m.locator("#pf-name").inputValue()
    if (st < 300) await m.evaluate(() => fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Rosa Delgado Ibarra" }) }))
    const filas = [["PATCH /me con el nombre " + payload, String(st), undefined], ["Nombre que muestra la app", shown, st >= 400 || shown === payload], ["¿Se ejecutó el script?", ejecutado ? "sí" : "no", !ejecutado]]
    await m.context().close()
    await mostrar(p, "XSS almacenado en el nombre de usuario", filas)
    verificar(todo(filas), "se ejecutó código")
  })
  await paso("Archivo que no es imagen: rechazado", async () => {
    const c = await apiLogin("adrian.olvera@lastkt.mx")
    const fd = new FormData()
    fd.append("file", new Blob(["esto no es una imagen"], { type: "image/jpeg" }), "falsa.jpg")
    const r = await fetch(`${WEB}/api/files?purpose=sede`, { method: "POST", headers: { origin: WEB, cookie: c }, body: fd })
    const body = await r.json().catch(() => ({}))
    const filas = [["POST /files (texto con extensión .jpg)", `${r.status} ${body?.error?.message ?? ""}`, r.status >= 400 && r.status < 500]]
    await mostrar(p, "Subida de archivos", filas)
    verificar(todo(filas), "aceptó un archivo que no es imagen")
  })
  await paso("Datos inválidos: la API los rechaza con el campo que falla", async () => {
    const c = await apiLogin("adrian.olvera@lastkt.mx")
    const r = await api("/invites", { method: "POST", cookie: c, body: { name: "", contact: "no-es-correo", role: "arbitro" } })
    const filas = [["POST /invites sin nombre y con contacto inválido", `${r.status} ${JSON.stringify(r.body?.error?.fields ?? r.body).slice(0, 160)}`, r.status === 400]]
    await mostrar(p, "Validación de datos", filas)
    verificar(todo(filas), "aceptó datos inválidos")
  })
})

await ev.flujo("Límites de intentos", p, async (paso) => {
  await esperar(61_000)
  await paso("5 contraseñas incorrectas bloquean la cuenta (con aviso)", async () => {
    const filas = []
    for (let i = 1; i <= 6; i++) {
      const r = await api("/auth/login", { method: "POST", body: { identifier: "rosa.delgado@lastkt.mx", password: "equivocada" + i } })
      filas.push([`Intento ${i}`, `${r.status} ${r.body?.error?.message ?? ""}`, i <= 5 ? r.status === 401 : r.status === 429])
    }
    await mostrar(p, "Bloqueo de cuenta por intentos fallidos", filas, "Del 6.º intento en adelante la cuenta queda bloqueada unos minutos o se entra con código por WhatsApp")
    verificar(todo(filas), "no bloqueó la cuenta")
  })
  await esperar(61_000)
  await paso("Más de 10 intentos por minuto desde la misma IP: 429", async () => {
    const filas = []
    for (let i = 1; i <= 12; i++) {
      const r = await api("/auth/login", { method: "POST", body: { identifier: "nadie@x.mx", password: "malamala1" } })
      if (i >= 9) filas.push([`Intento ${i}`, String(r.status), i <= 10 ? r.status === 401 : r.status === 429])
    }
    await mostrar(p, "Límite de intentos por IP (anti fuerza bruta)", filas)
    verificar(todo(filas), "no limitó los intentos")
  })
  await esperar(61_000)
})

await ev.flujo("Páginas internas", p, async (paso) => {
  await paso("/laboratorio y /catalogo: en producción responden 404", async () => {
    await mostrar(p, "Páginas internas", [["/laboratorio, /catalogo", "Solo se ocultan en el build de producción (next build); esta prueba corre en desarrollo, no aplica aquí", undefined]])
  })
})
ev.cerrar()
await b.close()
