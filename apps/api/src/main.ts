import { fileURLToPath } from "node:url"
import { createDb } from "@kaibil/db"
import { runMigrations } from "@kaibil/db/migrate"
import { createApp } from "./app"
import { DevMessenger } from "./auth/messenger"
import { FsStorage, S3Storage } from "./files/storage"
import { loadEnv } from "./env"

const env = loadEnv()
// En el build, las migraciones viajan junto a dist/main.js
const bundled = import.meta.url.endsWith("/dist/main.js") ? fileURLToPath(new URL("./migrations", import.meta.url)) : undefined
if (env.MIGRATE_ON_BOOT) await runMigrations(env.DATABASE_URL, bundled)
const db = createDb(env.DATABASE_URL)
// TODO(Fase 4): WhatsApp Business y correo. Mientras, los códigos se escriben en el log del servidor.
const storage =
  env.STORAGE_DRIVER === "s3"
    ? new S3Storage(env.S3_BUCKET!, { endpoint: env.S3_ENDPOINT, region: env.S3_REGION, accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! })
    : new FsStorage(env.STORAGE_DIR)
const app = await createApp({ env, db, messenger: new DevMessenger(), storage })
await app.listen({ port: env.PORT, host: "0.0.0.0" })
