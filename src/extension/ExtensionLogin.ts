import type { ExtensionCopyableField } from "./ExtensionCopyableField.js"

export interface ExtensionLogin {
  id: string
  name: string
  creationDate?: string | null
  revisionDate?: string
  organizationId?: string | null
  folderId?: string | null
  collectionIds?: string[]
  favorite?: boolean
  edit?: boolean
  viewPassword?: boolean
  username: string | null
  uri: string | null
  totpAvailable?: boolean
  copyableFields: ExtensionCopyableField[]
}
