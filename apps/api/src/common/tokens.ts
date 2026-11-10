/** Tokens de inyección. Se usan con @Inject explícito para no depender de la metadata de decoradores. */
export const DB = Symbol("DB")
export const ENV = Symbol("ENV")
export const MESSENGER = Symbol("MESSENGER")
export const STORAGE = Symbol("STORAGE")
