# @kaibil/api

API de una instancia: NestJS 12 sobre Fastify, Drizzle y PostgreSQL.

```bash
pnpm db:up                                   # PostgreSQL local (puerto 5433)
cp apps/api/.env.example apps/api/.env       # y cambia los secretos
pnpm --filter @kaibil/api dev                # http://localhost:4000 (aplica migraciones al arrancar)
pnpm --filter @kaibil/api test               # pruebas de punta a punta contra una base desechable
pnpm --filter @kaibil/api build && node apps/api/dist/main.js
```

## Convenciones

- Validación con los esquemas de `@kaibil/contracts`. Errores con forma `{ error: { code, message, fields? } }`.
- Toda ruta requiere sesión salvo `@Public()`; `@Roles(...)` revisa el rol activo.
- Inyección con `@Inject(...)` explícito: funciona con tsx, esbuild y vitest sin metadata de decoradores.
- Cambios sensibles en transacción con su registro en `audit_log`. Si algo debe quedar guardado aunque la respuesta sea error
  (intentos fallidos, cierre de sesiones por token robado), la transacción devuelve un resultado y el error se lanza después.

## Seguridad

- Contraseñas con Argon2id. Mismo tiempo de respuesta exista o no la cuenta.
- Token de acceso (JWT, 15 min) y refresh (30 días, rotación) en cookies httpOnly + SameSite=Lax. El refresh se guarda como hash.
  Reusar un refresh ya rotado cierra todas las sesiones de la cuenta.
- Cada petición revisa que la sesión siga viva: cerrar sesión, desactivar una cuenta o quitar un rol tiene efecto inmediato.
- Bloqueo de 15 min tras 5 contraseñas incorrectas. Códigos de 6 dígitos con 10 min de vigencia, 5 intentos y reenvío cada 60 s.
- CSRF: además de SameSite, toda petición que modifica datos debe venir de `WEB_ORIGIN`.
- Límite de peticiones por IP en login, códigos, invitaciones y primer arranque.

## Endpoints (módulo 1)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /health` | Público | Estado de la API y la base |
| `GET /instance` | Público | Marca, contacto y módulos (cuotas solo para admin) |
| `POST /instance/setup` | Público, una sola vez | Primer arranque: marca, primer admin, primera sede |
| `PATCH /instance` | Admin | Configuración |
| `POST /auth/login` | Público | Correo o teléfono + contraseña |
| `POST /auth/otp`, `/auth/otp/verify` | Público | Código por WhatsApp |
| `POST /auth/refresh`, `/auth/logout` | Sesión | Renovar o cerrar |
| `GET /auth/me`, `POST /auth/role` | Sesión | Perfil de sesión; cambiar de rol |
| `POST /auth/password/forgot`, `/reset`, `/change` | Público / sesión | Recuperar y cambiar contraseña |
| `GET /users`, `PATCH /users/:id` | Admin | Cuentas, roles de instancia, activar o desactivar |
| `PATCH /me` | Sesión | Nombre, correo, teléfono, preferencias |
| `POST /invites`, `GET /invites`, `DELETE /invites/:code` | Admin; DT para jugadores de su equipo | Invitaciones |
| `GET /invites/:code`, `POST /invites/:code/accept` | Público | Ver y aceptar invitación |
| `GET /audit` | Admin | Bitácora |
| `GET /notifications`, `POST /notifications/read` | Sesión | Avisos |

Pendiente para fases siguientes: envío real por WhatsApp/correo (hoy `DevMessenger` escribe los códigos en el log)
y subida de archivos (foto obligatoria del jugador al registrarse).
