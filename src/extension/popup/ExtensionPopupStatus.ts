export const extensionPopupStatus = {
  loading: "loading",
  loggedOut: "loggedOut",
  locked: "locked",
  error: "error",
  ready: "ready",
} as const

export type ExtensionPopupStatus = keyof typeof extensionPopupStatus
