import type { ExtensionCopyableField } from "../ExtensionCopyableField.js"
import type { ExtensionLogin } from "../ExtensionLogin.js"

export interface ExtensionPopupCommands {
  loginFill: (login: ExtensionLogin) => void
  loginEdit: (login: ExtensionLogin) => void
  fieldCopy: (login: ExtensionLogin, field: ExtensionCopyableField) => void
  totpCopy: (login: ExtensionLogin) => void
  loginAdd: () => void
  vaultSync: () => void
  vaultLock: () => void
  vaultLogout: () => void
  fullVaultOpen: () => void
  generatorOpen: () => void
  settingsOpen: () => void
  vaultUnlock: (masterPassword: string) => void
  biometricUnlock: () => void
  accountLogin: (credentials?: { email: string; password: string }) => void
  accountRegister: () => void
}
