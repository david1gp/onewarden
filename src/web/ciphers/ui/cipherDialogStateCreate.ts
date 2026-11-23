import { createEffect, createMemo, untrack } from "solid-js"
import { createSignalObject, type SignalObject } from "#ui/utils/createSignalObject.js"
import type { CipherDialogMode } from "../schemas/cipherDialogModeSchema.js"
import type { CipherFormData } from "../schemas/cipherFormDataSchema.js"
import type { CipherItem } from "../schemas/cipherItemSchema.js"
import type { CipherType } from "../schemas/cipherTypeSchema.js"
import { cipherDetailViewStateCreate } from "./cipherDetailViewStateCreate.js"
import type { CipherPresentationAdapter } from "./cipherPresentationAdapter.js"
import { cipherPresentationAdapterNoopCreate } from "./cipherPresentationAdapterNoopCreate.js"

export interface CipherDialogStateProps {
  openSignal?: SignalObject<boolean>
  mode?: () => CipherDialogMode
  cipherId?: () => string | null
  initialItem?: () => CipherItem | null
  defaultType?: () => CipherType | undefined
  adapter?: CipherPresentationAdapter
  onSaved?: (item: CipherItem) => Promise<void> | void
  onDeleted?: (id: string, hard: boolean) => Promise<void> | void
  onClosed?: () => void
  syncUrl?: boolean
  pathname?: () => string
  search?: () => string
  hash?: () => string
  navigateReplace?: (path: string) => void
}

export function cipherDialogStateCreate(props: CipherDialogStateProps) {
  const adapter = props.adapter ?? cipherPresentationAdapterNoopCreate()
  const internalOpen = createSignalObject(false)
  const openSignal = props.openSignal ?? internalOpen

  const mode = createSignalObject<CipherDialogMode>(untrack(() => props.mode?.() ?? "view"))
  const currentItem = createSignalObject<CipherItem | null>(untrack(() => props.initialItem?.() ?? null))
  const isLoading = createSignalObject(false)
  const isSaving = createSignalObject(false)
  const errorMessage = createSignalObject<string | null>(null)
  let loadRequestId = 0
  let mutationRequestId = 0

  const mutationRequestBegin = () => {
    mutationRequestId += 1
    return mutationRequestId
  }

  const mutationRequestIsCurrent = (requestId: number, cipherId?: string) => {
    if (requestId !== mutationRequestId) return false
    return cipherId === undefined || currentItem.get()?.id === cipherId
  }

  const mutationErrorThrow = (requestId: number, error: unknown, fallbackMessage: string) => {
    if (!mutationRequestIsCurrent(requestId)) return
    const message = error instanceof Error ? error.message : fallbackMessage
    errorMessage.set(message)
    throw new Error(message)
  }

  // Sync with prop changes
  createEffect(
    () => props.mode?.(),
    (initialMode) => {
      if (initialMode !== undefined) mode.set(initialMode)
    },
  )

  createEffect(
    () => props.initialItem?.(),
    (item) => {
      if (item === undefined) return
      currentItem.set(item)
      mutationRequestBegin()
    },
  )

  // Load cipher item if cipherId changes and mode is view or edit
  createEffect(
    () => (openSignal.get() ? props.cipherId?.() : null),
    (id) => {
      if (id && untrack(currentItem.get)?.id !== id) void loadCipher(id)
    },
  )

  // URL sync handling
  const syncUrlState = (isOpen: boolean, currentMode: CipherDialogMode, id: string | null) => {
    if (!props.syncUrl || typeof window === "undefined") return
    const currentUrl = `${props.pathname?.() ?? window.location.pathname}${props.search?.() ?? window.location.search}${props.hash?.() ?? window.location.hash}`
    const url = new URL(currentUrl, window.location.origin)
    const currentLocation = `${url.pathname}${url.search}${url.hash}`
    if (isOpen) {
      url.searchParams.set("dialog", currentMode === "create" ? "cipherCreate" : "cipher")
      if (id) {
        url.searchParams.set("cipherId", id)
      } else {
        url.searchParams.delete("cipherId")
      }
    } else {
      url.searchParams.delete("dialog")
      url.searchParams.delete("cipherId")
    }
    const newUrl = `${url.pathname}${url.search}${url.hash}`
    if (newUrl === currentLocation) return
    props.navigateReplace?.(newUrl)
  }

  createEffect(
    () => [openSignal.get(), mode.get(), currentItem.get()?.id ?? props.cipherId?.() ?? null] as const,
    ([open, currentMode, id]) => syncUrlState(open, currentMode, id),
  )

  const loadCipher = async (id: string) => {
    const requestId = ++loadRequestId
    mutationRequestBegin()
    isLoading.set(true)
    errorMessage.set(null)
    const result = await adapter.get(id)
    if (requestId !== loadRequestId) return
    isLoading.set(false)
    if (result.success) {
      currentItem.set(result.data)
    } else {
      errorMessage.set(result.errorMessage)
    }
  }

  const handleOpenChange = (open: boolean) => {
    openSignal.set(open)
    if (!open) {
      loadRequestId += 1
      mutationRequestBegin()
      errorMessage.set(null)
      if (props.onClosed) props.onClosed()
    }
  }

  const handleClose = () => {
    handleOpenChange(false)
  }

  const handleSwitchToEdit = () => {
    mode.set("edit")
  }

  const handleSave = async (formData: CipherFormData) => {
    const requestId = mutationRequestBegin()
    isSaving.set(true)
    errorMessage.set(null)
    try {
      const item = currentItem.get()
      const isEdit = mode.get() === "edit" && item !== null
      const result = isEdit ? await adapter.update(item.id, formData) : await adapter.create(formData)
      if (!mutationRequestIsCurrent(requestId, isEdit ? item.id : undefined)) return
      if (!result.success) {
        errorMessage.set(result.errorMessage)
        return
      }
      currentItem.set(result.data)
      if (props.onSaved) await props.onSaved(result.data)
      handleClose()
    } catch (error) {
      if (!mutationRequestIsCurrent(requestId)) return
      errorMessage.set(error instanceof Error ? error.message : "Failed to save cipher.")
    } finally {
      if (requestId === mutationRequestId) isSaving.set(false)
    }
  }

  const handleToggleFavorite = async (id: string): Promise<void> => {
    const item = currentItem.get()
    if (!item || item.id !== id) return
    const requestId = mutationRequestBegin()
    const newFav = !item.favorite
    currentItem.set({ ...item, favorite: newFav })
    try {
      const result = await adapter.favorite(id, newFav)
      if (!mutationRequestIsCurrent(requestId, id)) return
      if (!result.success) {
        currentItem.set(item)
        mutationErrorThrow(requestId, new Error(result.errorMessage), result.errorMessage)
      }
    } catch (error) {
      if (!mutationRequestIsCurrent(requestId, id)) return
      currentItem.set(item)
      mutationErrorThrow(requestId, error, "Failed to update favorite status.")
    }
  }

  const handleDelete = async (id: string, hard: boolean): Promise<void> => {
    const requestId = mutationRequestBegin()
    try {
      const result = hard ? await adapter.hardDelete(id) : await adapter.softDelete(id)
      if (!mutationRequestIsCurrent(requestId, id)) return
      if (!result.success) mutationErrorThrow(requestId, new Error(result.errorMessage), result.errorMessage)
      if (props.onDeleted) await props.onDeleted(id, hard)
      if (!mutationRequestIsCurrent(requestId, id)) return
      handleClose()
    } catch (error) {
      mutationErrorThrow(requestId, error, "Failed to delete cipher.")
    }
  }

  const handleRestore = async (id: string): Promise<void> => {
    const requestId = mutationRequestBegin()
    try {
      const result = await adapter.restore(id)
      if (!mutationRequestIsCurrent(requestId, id)) return
      if (result.success) {
        currentItem.set(result.data)
        if (props.onSaved) await props.onSaved(result.data)
        return
      }
      mutationErrorThrow(requestId, new Error(result.errorMessage), result.errorMessage)
    } catch (error) {
      mutationErrorThrow(requestId, error, "Failed to restore cipher.")
    }
  }

  const handleArchive = async (id: string, archived: boolean): Promise<void> => {
    const requestId = mutationRequestBegin()
    try {
      const result = await adapter.archive(id, archived)
      if (!mutationRequestIsCurrent(requestId, id)) return
      if (result.success) {
        currentItem.set(result.data)
        if (props.onSaved) await props.onSaved(result.data)
        return
      }
      mutationErrorThrow(requestId, new Error(result.errorMessage), result.errorMessage)
    } catch (error) {
      mutationErrorThrow(requestId, error, "Failed to update archive status.")
    }
  }

  const handleClone = async (id: string): Promise<void> => {
    const requestId = mutationRequestBegin()
    try {
      const result = await adapter.clone(id)
      if (!mutationRequestIsCurrent(requestId, id)) return
      if (result.success) {
        currentItem.set(result.data)
        if (props.onSaved) await props.onSaved(result.data)
        mode.set("view")
        return
      }
      mutationErrorThrow(requestId, new Error(result.errorMessage), result.errorMessage)
    } catch (error) {
      mutationErrorThrow(requestId, error, "Failed to clone cipher.")
    }
  }

  const handleShare = async (id: string, organizationId: string, collectionIds: string[]): Promise<void> => {
    const item = currentItem.get()
    if (!item || item.id !== id) return
    const requestId = mutationRequestBegin()
    try {
      const result = item.organizationId
        ? await adapter.updateCollections(id, collectionIds)
        : await adapter.share(id, organizationId, collectionIds, item)
      if (!mutationRequestIsCurrent(requestId, id)) return
      if (result.success) {
        currentItem.set(result.data)
        if (props.onSaved) await props.onSaved(result.data)
        return
      }
      mutationErrorThrow(requestId, new Error(result.errorMessage), result.errorMessage)
    } catch (error) {
      mutationErrorThrow(requestId, error, "Failed to share cipher.")
    }
  }

  const handleUploadAttachment = async (id: string, file: File): Promise<void> => {
    const requestId = mutationRequestBegin()
    try {
      const result = await adapter.uploadAttachment(id, file, file.name)
      if (!mutationRequestIsCurrent(requestId, id)) return
      if (result.success) {
        currentItem.set(result.data)
        if (props.onSaved) await props.onSaved(result.data)
        return
      }
      mutationErrorThrow(requestId, new Error(result.errorMessage), result.errorMessage)
    } catch (error) {
      mutationErrorThrow(requestId, error, "Failed to upload attachment.")
    }
  }

  const handleDeleteAttachment = async (id: string, attachmentId: string): Promise<void> => {
    const requestId = mutationRequestBegin()
    try {
      const result = await adapter.deleteAttachment(id, attachmentId)
      if (!mutationRequestIsCurrent(requestId, id)) return
      if (result.success) {
        const current = currentItem.get()
        if (current) {
          const updatedAttachments = (current.attachments ?? []).filter((a) => a.id !== attachmentId)
          const updatedItem = {
            ...current,
            attachments: updatedAttachments.length > 0 ? updatedAttachments : null,
          }
          currentItem.set(updatedItem)
          if (props.onSaved) await props.onSaved(updatedItem)
        }
        return
      }
      mutationErrorThrow(requestId, new Error(result.errorMessage), result.errorMessage)
    } catch (error) {
      mutationErrorThrow(requestId, error, "Failed to delete attachment.")
    }
  }

  const dialogTitle = createMemo(() => {
    const currentMode = mode.get()
    if (currentMode === "create") return "Add New Cipher Item"
    if (currentMode === "edit") return `Edit ${currentItem.get()?.name ?? "Cipher"}`
    return currentItem.get()?.name ?? "Cipher Details"
  })

  const detailState = cipherDetailViewStateCreate({
    item: currentItem.get,
    collections: () => [],
    actions: {
      copyToClipboard: adapter.copyToClipboard,
      toggleFavorite: handleToggleFavorite,
      delete: handleDelete,
      restore: handleRestore,
      archive: handleArchive,
      clone: handleClone,
      share: handleShare,
      uploadAttachment: handleUploadAttachment,
      deleteAttachment: handleDeleteAttachment,
    },
    onEdit: handleSwitchToEdit,
  })

  return {
    isOpen: openSignal.get,
    mode: mode.get,
    currentItem: currentItem.get,
    isLoading: isLoading.get,
    isSaving: isSaving.get,
    errorMessage: errorMessage.get,
    detailState,
    dialogTitle,
    handleOpenChange,
    handleClose,
    handleSwitchToEdit,
    handleSave,
    handleToggleFavorite,
    handleDelete,
    handleRestore,
    handleArchive,
    handleClone,
    handleShare,
    handleUploadAttachment,
    handleDeleteAttachment,
  }
}
