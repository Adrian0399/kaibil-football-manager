import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    // Crea y migra una base real: más lento que una prueba unitaria
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
})
