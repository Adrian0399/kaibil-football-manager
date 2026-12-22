# infra

- `docker/` Dockerfiles de web y API.
- `compose/dev.yml` solo la base de datos, para desarrollo. `compose/instance.yml` una instancia completa (web, API, PostgreSQL y Caddy) para QA y PROD.
- `caddy/` proxy y HTTPS.
- `env/` configuración de cada ambiente. Solo se versionan los `.example`.
- `scripts/ambiente.sh` crea, sube y baja QA y PROD.
- `instances/` inventario de dueños (dominio, IP, versión, paquete). **Sin secretos.**

## Ambientes

| | DEV | QA | PROD |
|---|---|---|---|
| Rama | `develop` | `qa` | `main` |
| Para qué | Programar | Probar antes de publicar | Usuarios reales |
| Levantar | `pnpm db:up && pnpm dev` | `pnpm qa:up` | `pnpm prod:up` |
| Detener | Ctrl+C | `pnpm qa:down` | `pnpm prod:down` |
| En local | http://localhost:3000 | http://localhost:8081 | http://localhost:8082 |
| Configuración | `apps/api/.env` | `infra/env/.env.qa` | `infra/env/.env.prod` |
| Base de datos | `kaibil-dev-db-1` | `kaibil-qa-db-1` | `kaibil-prod-db-1` |

Cada ambiente tiene su base, sus fotos y sus secretos. Los cambios avanzan `develop` → `qa` → `main`, con un pull request en cada paso. Las pruebas (CI) corren solo en `develop`: pasa a `qa` únicamente lo que esté en verde. Las imágenes de QA y PROD no llevan archivos de prueba.

QA y PROD usan los archivos que tengas en el disco, no la rama remota: cambia de rama antes de levantarlos (el script avisa si no coincide).

## En un servidor

Un servidor por ambiente, con Docker y Git, el dominio apuntando a su IP y los puertos 80 y 443 abiertos:

```bash
git clone -b qa <repositorio> && cd <carpeta>           # PROD: -b main
infra/scripts/ambiente.sh crear qa https://qa.tudominio.com
infra/scripts/ambiente.sh subir qa
```

Al terminar, entra de inmediato y completa la configuración inicial: mientras no haya administrador, cualquiera que abra la página puede crearlo.

Para actualizar: `git pull && infra/scripts/ambiente.sh subir qa`. Las migraciones se aplican al arrancar.

- Guarda una copia de `infra/env/.env.<ambiente>` fuera del servidor. Sin `POSTGRES_PASSWORD` se pierde el acceso a la base.
- `docker compose down -v` borra la base y las fotos. `ambiente.sh bajar` no lo hace.
- Aún faltan los respaldos y el envío real de mensajes: los códigos de acceso solo salen en `ambiente.sh logs <ambiente> api`.
