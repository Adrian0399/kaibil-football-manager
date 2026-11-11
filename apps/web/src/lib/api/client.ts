/**
 * Cliente de la API. El navegador la ve en /api (proxy de Next en desarrollo, Caddy en producción),
 * así las cookies de sesión son del mismo sitio y nunca se leen desde JavaScript.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message)
  }
}

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; signal?: AbortSignal }

let refreshing: Promise<boolean> | null = null

/** Renueva la sesión una sola vez aunque varias peticiones fallen a la vez. */
function refresh() {
  refreshing ??= fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0))
  return refreshing
}

async function parse(res: Response) {
  if (res.status === 204) return undefined
  const text = await res.text()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

async function request<T>(path: string, init: RequestInit, retry = true): Promise<T> {
  const res = await fetch(`/api${path}`, { ...init, credentials: "same-origin" })
  // Token de acceso vencido: se renueva y se repite la petición
  if (res.status === 401 && retry && !path.startsWith("/auth/")) {
    if (await refresh()) return request<T>(path, init, false)
  }
  const data = await parse(res)
  if (!res.ok) {
    const e = (data as { error?: { code: string; message: string; fields?: Record<string, string> } })?.error
    throw new ApiError(res.status, e?.code ?? "http", e?.message ?? "Algo salió mal. Intenta de nuevo.", e?.fields)
  }
  return data as T
}

export function api<T>(path: string, opts: Options = {}): Promise<T> {
  return request<T>(path, {
    method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
    headers: opts.body === undefined ? undefined : { "content-type": "application/json" },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: opts.signal,
  })
}

/** Sube una imagen (multipart). Devuelve el id y la URL ya procesada por la API. */
export function upload(path: string, file: Blob, filename = "foto.jpg") {
  const form = new FormData()
  form.append("file", file, filename)
  return request<{ id: string; url: string; width: number; height: number }>(path, { method: "POST", body: form })
}

/** URL pública de un archivo de la API. */
export const fileUrl = (path: string | null | undefined) => (path ? `/api${path}` : undefined)

/** Mensaje de error para mostrar al usuario. */
export function errorMessage(e: unknown) {
  return e instanceof ApiError ? e.message : "No hay conexión con el servidor. Intenta de nuevo."
}
