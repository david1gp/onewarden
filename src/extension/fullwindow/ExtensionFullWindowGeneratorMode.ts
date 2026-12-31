export const extensionFullWindowGeneratorMode = {
  passphrase: "passphrase",
  password: "password",
} as const

export type ExtensionFullWindowGeneratorMode = keyof typeof extensionFullWindowGeneratorMode
