import type { ExtensionLoginChallenge } from "../auth/extensionLoginChallengeSchema.js"
import type { ExtensionBackgroundCipherSummary } from "../background/extensionBackgroundCipherSummarySchema.js"
import type { ExtensionBackgroundCollectionDto } from "../background/extensionBackgroundCollectionDtoSchema.js"
import type { ExtensionBackgroundFolderDto } from "../background/extensionBackgroundFolderDtoSchema.js"
import type { ExtensionCipherDetailReadResult } from "../background/extensionCipherDetailReadResultSchema.js"
import type { ExtensionBiometricStatus } from "../biometric/extensionBiometricStatusSchema.js"
import type { ExtensionPersonalLoginCipher } from "../crypto/extensionPersonalLoginCipherSchema.js"
import type { ExtensionProfile } from "../crypto/extensionProfileSchema.js"
import type { ExtensionLogin } from "../ExtensionLogin.js"
import type { ExtensionAutofillPolicy } from "../storage/extensionAutofillPolicySchema.js"
import type { ExtensionLockPolicy } from "../storage/extensionLockPolicySchema.js"
import type { ExtensionFullWindowEnvironmentSaveStatus } from "./ExtensionFullWindowEnvironmentSaveStatus.js"
import type { ExtensionFullWindowEnvironmentSettings } from "./ExtensionFullWindowEnvironmentSettings.js"
import type { ExtensionFullWindowSecuritySaveStatus } from "./ExtensionFullWindowSecuritySaveStatus.js"
import type { ExtensionFullWindowStatus } from "./ExtensionFullWindowStatus.js"

export interface ExtensionFullWindowViewModel {
  status: ExtensionFullWindowStatus
  hostname: string | null
  logins: ExtensionLogin[]
  selectedLoginCipher: ExtensionPersonalLoginCipher | null
  loginDetailLoading: boolean
  folders: ExtensionBackgroundFolderDto[]
  collections: ExtensionBackgroundCollectionDto[]
  profile: ExtensionProfile | null
  resourcesLoading: boolean
  secureNotes: ExtensionBackgroundCipherSummary[]
  selectedSecureNote: ExtensionCipherDetailReadResult | null
  secureNotesLoading: boolean
  secureNoteDetailLoading: boolean
  cards: ExtensionBackgroundCipherSummary[]
  selectedCard: ExtensionCipherDetailReadResult | null
  cardsLoading: boolean
  cardDetailLoading: boolean
  identities: ExtensionBackgroundCipherSummary[]
  selectedIdentity: ExtensionCipherDetailReadResult | null
  identitiesLoading: boolean
  identityDetailLoading: boolean
  sshKeys: ExtensionBackgroundCipherSummary[]
  selectedSshKey: ExtensionCipherDetailReadResult | null
  sshKeysLoading: boolean
  sshKeyDetailLoading: boolean
  errorMessage: string | null
  authChallenge: ExtensionLoginChallenge | null
  authMessage: string | null
  busy: boolean
  copiedFieldKey: string | null
  attachmentOperationId: string | null
  attachmentProgress: number | null
  fillAvailable: boolean
  environment: ExtensionFullWindowEnvironmentSettings
  environmentSaveStatus: ExtensionFullWindowEnvironmentSaveStatus
  lockPolicy: ExtensionLockPolicy | null
  securitySaveStatus: ExtensionFullWindowSecuritySaveStatus
  autofillPolicy: ExtensionAutofillPolicy | null
  autofillSaveStatus: ExtensionFullWindowSecuritySaveStatus
  biometricStatus: ExtensionBiometricStatus | null
  biometricSaveStatus: ExtensionFullWindowSecuritySaveStatus
  biometricErrorMessage: string | null
}
