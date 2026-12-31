import type { ExtensionFullWindowRegion } from "./ExtensionFullWindowRegion.js"

export interface ExtensionFullWindowEnvironmentSettings {
  region: ExtensionFullWindowRegion
  base: string
  webVault: string
  api: string
  identity: string
  icons: string
  notifications: string
  events: string
}
