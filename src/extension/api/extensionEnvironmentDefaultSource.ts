import type { ExtensionEnvironmentSource } from "./extensionEnvironmentSourceSchema.js"

export const extensionEnvironmentDefaultSource = {
  base: "https://onewarden.contentoren.de",
} as const satisfies ExtensionEnvironmentSource
