export const extensionFullWindowStatus = {
  loading: "loading",
  loggedOut: "loggedOut",
  locked: "locked",
  error: "error",
  ready: "ready",
} as const

export type ExtensionFullWindowStatus = keyof typeof extensionFullWindowStatus
