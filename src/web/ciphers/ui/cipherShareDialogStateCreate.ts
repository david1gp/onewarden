import { createEffect, untrack } from "solid-js"
import { createSignalObject, type SignalObject } from "#ui/utils/createSignalObject.js"
import type { VaultCollection } from "../../vault/model/vaultCollectionSchema.js"
import type { CipherItem } from "../schemas/cipherItemSchema.js"

export interface CipherShareDialogStateProps {
  openSignal?: SignalObject<boolean>
  finalFocusEl?: HTMLElement
  item: () => CipherItem | null
  collections?: () => readonly VaultCollection[]
  onShare?: (organizationId: string, collectionIds: string[]) => Promise<void> | void
  onClose?: () => void
}

export function cipherShareDialogStateCreate(props: CipherShareDialogStateProps) {
  const internalOpen = createSignalObject(false)
  const openSignal = props.openSignal ?? internalOpen

  const initialItem = untrack(() => props.item())
  const organizationId = createSignalObject(initialItem?.organizationId ?? "")
  const collectionIds = createSignalObject<string[]>([...(initialItem?.collectionIds ?? [])])
  const isSharing = createSignalObject(false)
  const errorMessage = createSignalObject<string | null>(null)

  createEffect(
    () => props.item(),
    (it) => {
      if (it) {
        organizationId.set(it.organizationId ?? "")
        collectionIds.set([...(it.collectionIds ?? [])])
      }
    },
    { defer: true },
  )

  const handleOpenChange = (open: boolean) => {
    openSignal.set(open)
    if (!open) {
      errorMessage.set(null)
      if (props.onClose) props.onClose()
    }
  }

  const handleClose = () => {
    handleOpenChange(false)
  }

  const handleShare = async (e?: Event) => {
    if (e) e.preventDefault()
    const orgId = organizationId.get().trim()
    if (!orgId) {
      errorMessage.set("Organization ID is required.")
      return
    }

    if (collectionIds.get().length === 0) {
      errorMessage.set("At least one Collection ID is required.")
      return
    }

    if (!props.onShare) return

    isSharing.set(true)
    errorMessage.set(null)
    try {
      await props.onShare(orgId, collectionIds.get())
      handleClose()
    } catch (err: any) {
      errorMessage.set(err?.message ?? "Failed to share cipher to organization.")
    } finally {
      isSharing.set(false)
    }
  }

  return {
    isOpen: openSignal.get,
    organizationId,
    collectionIds,
    collectionOptions: () => (props.collections?.() ?? []).map((collection) => collection.id),
    collectionName: (id: string) => props.collections?.().find((collection) => collection.id === id)?.name ?? id,
    isSharing: isSharing.get,
    errorMessage: errorMessage.get,
    itemName: () => props.item()?.name ?? "Cipher",
    isAlreadyShared: () => !!props.item()?.organizationId,
    handleOpenChange,
    handleClose,
    handleShare,
  }
}
