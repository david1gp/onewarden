import type { ExtensionBiometricStatus } from "../biometric/extensionBiometricStatusSchema.js"
import type { ExtensionLogin } from "../ExtensionLogin.js"
import type { ExtensionPopupStatus } from "./ExtensionPopupStatus.js"

export interface ExtensionPopupViewModel {
  status: ExtensionPopupStatus
  hostname: string | null
  logins: ExtensionLogin[]
  errorMessage: string | null
  busy: boolean
  copiedFieldKey: string | null
  fillAvailable: boolean
  biometricStatus: ExtensionBiometricStatus | null
}
