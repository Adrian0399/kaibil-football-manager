import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve, sep } from "node:path"

/**
 * Dónde viven los archivos de la instancia.
 * - fs: volumen del servidor (por defecto). Se respalda junto con la base.
 * - s3: cualquier servicio compatible (Cloudflare R2, Backblaze B2, AWS S3).
 */
export interface Storage {
  put(key: string, body: Buffer, mime: string): Promise<void>
  get(key: string): Promise<Buffer | null>
  delete(key: string): Promise<void>
}

export class FsStorage implements Storage {
  private readonly root: string
  constructor(dir: string) {
    this.root = resolve(dir)
  }

  /** Evita que una llave manipulada salga de la carpeta. */
  private path(key: string) {
    const p = resolve(join(this.root, key))
    if (!p.startsWith(this.root + sep)) throw new Error("Llave de archivo no válida")
    return p
  }

  async put(key: string, body: Buffer) {
    const p = this.path(key)
    await mkdir(dirname(p), { recursive: true })
    await writeFile(p, body)
  }

  async get(key: string) {
    try {
      return await readFile(this.path(key))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null
      throw e
    }
  }

  async delete(key: string) {
    await rm(this.path(key), { force: true })
  }
}

export class S3Storage implements Storage {
  private readonly client: S3Client
  constructor(
    private readonly bucket: string,
    opts: { endpoint?: string; region: string; accessKeyId: string; secretAccessKey: string },
  ) {
    this.client = new S3Client({
      region: opts.region,
      endpoint: opts.endpoint,
      forcePathStyle: !!opts.endpoint,
      credentials: { accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey },
    })
  }

  async put(key: string, body: Buffer, mime: string) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: mime }))
  }

  async get(key: string) {
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }))
      return res.Body ? Buffer.from(await res.Body.transformToByteArray()) : null
    } catch (e) {
      if ((e as { name?: string }).name === "NoSuchKey") return null
      throw e
    }
  }

  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }))
  }
}
