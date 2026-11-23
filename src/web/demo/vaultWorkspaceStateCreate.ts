import { createEffect, createMemo, onCleanup, onSettled, untrack } from "solid-js"
import * as v from "valibot"
import { createSignalObject, type SignalObject } from "#ui/utils/createSignalObject.js"
import { type VaultSort, vaultSortSchema } from "../../shared/vault/vaultSortSchema.js"
import { webAuthSessionDefault } from "../auth/model/webAuthSessionDefault.js"
import { webCipherPresentationAdapterCreate } from "../ciphers/actions/webCipherPresentationAdapterCreate.js"
import { cipherItemFromDemo } from "../ciphers/model/cipherItemFromDemo.js"
import { cipherTypeToCategory } from "../ciphers/model/cipherTypeToCategory.js"
import type { CipherDialogMode } from "../ciphers/schemas/cipherDialogModeSchema.js"
import type { CipherItem } from "../ciphers/schemas/cipherItemSchema.js"
import type { CipherPresentationAdapter } from "../ciphers/ui/cipherPresentationAdapter.js"
import { cipherDialogStateCreate } from "../ciphers/ui/cipherDialogStateCreate.js"
import type { VaultCollection } from "../vault/model/vaultCollectionSchema.js"
import { vaultFilterApply } from "../vault/model/vaultFilterApply.js"
import type { VaultFolder } from "../vault/model/vaultFolderSchema.js"
import type { VaultItemCategory } from "../vault/model/vaultItemCategorySchema.js"
import { vaultItemOwnershipResolve } from "../vault/model/vaultItemOwnershipResolve.js"
import { vaultItemsSortApply } from "../vault/model/vaultItemsSortApply.js"
import { vaultKeyboardWorkflowHandle } from "../vault/model/vaultKeyboardWorkflowHandle.js"
import { vaultOwnershipScopeResolve } from "../vault/model/vaultOwnershipScopeResolve.js"
import { vaultSortStorageLoad } from "../vault/model/vaultSortStorageLoad.js"
import { vaultSortStorageSave } from "../vault/model/vaultSortStorageSave.js"
import { vaultUrlStateParse } from "../vault/model/vaultUrlStateParse.js"
import { vaultUrlStateSync } from "../vault/model/vaultUrlStateSync.js"
import { vaultDemoStore } from "./vaultDemoStore.js"
import type { VaultItem } from "./vaultItemSchema.js"

export interface VaultWorkspaceProps {
  initialItems?: readonly VaultItem[]
  initialFolders?: readonly VaultFolder[]
  initialCollections?: readonly VaultCollection[]
  items?: () => readonly VaultItem[]
  folders?: () => readonly VaultFolder[]
  collections?: () => readonly VaultCollection[]
  profile?: () => { id?: string; name?: string; email?: string } | undefined
  includeDeleted?: boolean
  defaultSelectedId?: string
  defaultVault?: string
  defaultCategory?: string
  defaultFolder?: string | null
  defaultCollection?: string | null
  enableUrlSync?: boolean
  pathname?: () => string
  search?: () => string
  hash?: () => string
  navigateReplace?: (path: string) => void
  enableKeyboardWorkflows?: boolean
  apiBacked?: boolean
  adapter?: CipherPresentationAdapter
  loadItemsOnMount?: boolean
  loadItemsWhen?: () => boolean
  onItemsChange?: (items: readonly VaultItem[]) => void
  onSelectItem?: (id: string | null) => void
  onToggleFavorite?: (id: string) => Promise<void> | void
  onRestoreItem?: (id: string) => void
  onPermanentlyDeleteItem?: (id: string) => void
  fillAvailable?: () => boolean
  onFill?: (item: CipherItem) => void
}

function vaultItemFromCipher(cipher: CipherItem): VaultItem {
  return {
    id: cipher.id,
    title: cipher.name,
    category: cipherTypeToCategory(cipher.type),
    vault: cipher.organizationId ? "Acme Corporation" : "My Vault",
    ownership: cipher.organizationId ? "organization" : "personal",
    organizationId: cipher.organizationId,
    folderId: cipher.folderId,
    collectionIds: cipher.collectionIds ?? [],
    favorite: cipher.favorite,
    username: cipher.login?.username ?? undefined,
    password: cipher.login?.password ?? undefined,
    passwordHistory: cipher.passwordHistory ?? undefined,
    totp: cipher.login?.totp ?? undefined,
    url: cipher.login?.uris?.[0]?.uri ?? undefined,
    notes: cipher.notes ?? undefined,
    folder: cipher.folderName ?? undefined,
    updatedAt: cipher.revisionDate ?? "Just now",
    createdAt: cipher.creationDate ?? "Recently",
    deletedDate: cipher.deletedDate,
    archivedDate: cipher.archivedDate,
    customFields: cipher.fields?.map((field) => ({
      label: field.name,
      value: field.value,
      concealed: field.type === 1,
    })),
  }
}

export function vaultWorkspaceStateCreate(props: VaultWorkspaceProps = {}) {
  const session = webAuthSessionDefault()
  const adapter = props.adapter ?? webCipherPresentationAdapterCreate()
  const cipherItems = createSignalObject<readonly CipherItem[]>([])
  const apiItems = createSignalObject<readonly VaultItem[] | null>(null)
  const isApiBacked = props.apiBacked ?? false
  let apiListRequested = false
  const urlState = untrack(() =>
    props.enableUrlSync && (props.search !== undefined || typeof window !== "undefined")
      ? vaultUrlStateParse(props.search?.() ?? window.location.search)
      : {},
  )

  const localItems =
    props.items === undefined && props.initialItems !== undefined
      ? createSignalObject<readonly VaultItem[]>(props.initialItems)
      : null
  const sourceItems = () => {
    const fetchedItems = apiItems.get()
    if (fetchedItems !== null) return fetchedItems
    return props.items?.() ?? localItems?.get() ?? vaultDemoStore.activeItems()
  }
  const items = () => {
    const list = sourceItems()
    if (props.includeDeleted || selectedCategory.get() === "trash") return list
    return list.filter((item) => !(item.deletedAt ?? item.deletedDate))
  }
  const navigationItems = () => sourceItems()

  const localFolders = createSignalObject<readonly VaultFolder[]>(props.initialFolders ?? [])
  const localCollections = createSignalObject<readonly VaultCollection[]>(props.initialCollections ?? [])
  const folders = props.folders ?? localFolders.get
  const collections = props.collections ?? localCollections.get

  const initialVault = urlState.vault ?? props.defaultVault ?? "all"
  const selectedVault = createSignalObject(vaultOwnershipScopeResolve(initialVault) ?? initialVault)
  const selectedCategory = createSignalObject<VaultItemCategory>(
    (urlState.category as VaultItemCategory) ?? (props.defaultCategory as VaultItemCategory) ?? "all",
  )
  const selectedFolder = createSignalObject<string | null>(urlState.folder ?? props.defaultFolder ?? null)
  const selectedCollection = createSignalObject<string | null>(urlState.collection ?? props.defaultCollection ?? null)
  const searchQuery = createSignalObject(urlState.search ?? "")
  const selectedItemId = createSignalObject<string | null>(
    urlState.selectedItemId ?? untrack(() => props.defaultSelectedId ?? items()[0]?.id) ?? null,
  )
  const formMode = createSignalObject<"none" | "add" | "edit">("none")
  const activeMobileTab = createSignalObject<"nav" | "list" | "detail">("list")
  const searchInputElement = createSignalObject<HTMLInputElement | null>(null)

  const currentFilter = () => ({
    vault: selectedVault.get(),
    category: selectedCategory.get(),
    folder: selectedFolder.get(),
    collection: selectedCollection.get(),
    search: searchQuery.get(),
    selectedItemId: selectedItemId.get(),
    includeDeleted: props.includeDeleted ?? false,
  })

  const selectedSort = createSignalObject<VaultSort>(vaultSortStorageLoad())

  const sortSignal: SignalObject<string> = {
    get: () => selectedSort.get(),
    set: (sort: string) => {
      const parsed = v.safeParse(vaultSortSchema, sort)
      if (!parsed.success) return
      selectedSort.set(parsed.output)
      vaultSortStorageSave(parsed.output)
    },
  }

  const selectSort = (sort: string) => {
    sortSignal.set(sort)
  }

  const filteredItems = () => vaultItemsSortApply(vaultFilterApply(items(), currentFilter()), selectedSort.get())

  const selectedItem = () => {
    const currentId = selectedItemId.get()
    if (!currentId) return null
    return filteredItems().find((item) => item.id === currentId) ?? null
  }

  const selectedCipherItem = createMemo(() => {
    const selectedId = selectedItemId.get()
    if (!selectedId) return null
    const fetchedCipher = cipherItems.get().find((cipher) => cipher.id === selectedId)
    if (fetchedCipher) return fetchedCipher
    const item = selectedItem()
    return item ? cipherItemFromDemo(item) : null
  })

  const sourceItemsUpdate = (next: readonly VaultItem[]) => {
    localItems?.set(next)
    if (apiItems.get() !== null) apiItems.set(next)
    props.onItemsChange?.(next)
  }

  const syncUrlIfEnabled = () => {
    if (!props.enableUrlSync) return
    vaultUrlStateSync(currentFilter(), {
      hash: props.hash,
      navigateReplace: props.navigateReplace,
      pathname: props.pathname,
      search: props.search,
    })
  }

  const selectVault = (vault: string) => {
    selectedVault.set(vaultOwnershipScopeResolve(vault) ?? vault)
    selectedCategory.set("all")
    selectedFolder.set(null)
    selectedCollection.set(null)
    activeMobileTab.set("list")
    queueMicrotask(syncUrlIfEnabled)
  }

  const selectCategory = (category: string) => {
    selectedCategory.set(category as VaultItemCategory)
    selectedFolder.set(null)
    selectedCollection.set(null)
    activeMobileTab.set("list")
    queueMicrotask(syncUrlIfEnabled)
  }

  const selectFolder = (folder: string | null) => {
    selectedFolder.set(folder)
    selectedCollection.set(null)
    activeMobileTab.set("list")
    queueMicrotask(syncUrlIfEnabled)
  }

  const selectCollection = (collection: string | null) => {
    selectedCollection.set(collection)
    selectedFolder.set(null)
    activeMobileTab.set("list")
    queueMicrotask(syncUrlIfEnabled)
  }

  const selectItem = (id: string) => {
    selectedItemId.set(id)
    formMode.set("none")
    activeMobileTab.set("detail")
    props.onSelectItem?.(id)
    if (isApiBacked) void cipherRefresh(id).catch(() => {})
    queueMicrotask(syncUrlIfEnabled)
  }

  const setSearchQuery = (query: string) => {
    searchQuery.set(query)
    queueMicrotask(syncUrlIfEnabled)
  }

  const clearSearch = () => setSearchQuery("")

  const resetFilter = () => {
    selectedVault.set("all")
    selectedCategory.set("all")
    selectedFolder.set(null)
    selectedCollection.set(null)
    searchQuery.set("")
    queueMicrotask(syncUrlIfEnabled)
  }

  const startAdd = () => {
    formMode.set("add")
    activeMobileTab.set("detail")
  }

  const startEdit = () => {
    if (!selectedItem()) return
    formMode.set("edit")
    activeMobileTab.set("detail")
  }

  const cancelForm = () => formMode.set("none")

  const selectItemAfterMutation = (id: string | null, mobileTab: "nav" | "list" | "detail") => {
    selectedItemId.set(id)
    formMode.set("none")
    activeMobileTab.set(mobileTab)
    queueMicrotask(syncUrlIfEnabled)
  }

  const saveItem = (itemToSave: VaultItem) => {
    if (localItems) {
      const now = new Date()
      const formattedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
      const existing = localItems.get().find((item) => item.id === itemToSave.id)
      const finalizedItem: VaultItem = {
        ...itemToSave,
        id: itemToSave.id || `item-${Date.now()}`,
        createdAt: existing?.createdAt ?? itemToSave.createdAt ?? formattedDate,
        updatedAt: formattedDate,
      }
      if (existing) {
        localItems.set(localItems.get().map((item) => (item.id === finalizedItem.id ? finalizedItem : item)))
      } else {
        localItems.set([...localItems.get(), finalizedItem])
      }
      selectedItemId.set(finalizedItem.id)
      formMode.set("none")
      return
    }

    const saveResult = vaultDemoStore.saveItem(itemToSave)
    if (saveResult.success) selectedItemId.set(saveResult.data.id)
    formMode.set("none")
  }

  const initialAddCategory = (): VaultItem["category"] => {
    const category = selectedCategory.get()
    if (
      category === "login" ||
      category === "secureNote" ||
      category === "creditCard" ||
      category === "identity" ||
      category === "sshKey"
    ) {
      return category
    }
    return "login"
  }

  const itemToEdit = () => (formMode.get() === "edit" ? selectedItem() : null)

  const toggleFavorite = async (id: string): Promise<void> => {
    if (!isApiBacked) {
      if (localItems) {
        const item = localItems.get().find((candidate) => candidate.id === id)
        if (!item || vaultItemOwnershipResolve(item) !== "personal") return
        localItems.set(
          localItems
            .get()
            .map((candidate) => (candidate.id === id ? { ...candidate, favorite: !candidate.favorite } : candidate)),
        )
      } else {
        vaultDemoStore.toggleFavorite(id)
      }
      props.onToggleFavorite?.(id)
      return
    }

    const current = items().find((item) => item.id === id)
    if (!current) return
    const favorite = !current.favorite
    sourceItemsUpdate(sourceItems().map((item) => (item.id === id ? { ...item, favorite } : item)))
    const result = await adapter.favorite(id, favorite)
    if (!result.success) {
      sourceItemsUpdate(sourceItems().map((item) => (item.id === id ? { ...item, favorite: !favorite } : item)))
      throw new Error(result.errorMessage)
    }
    cipherItems.set(cipherItems.get().map((cipher) => (cipher.id === id ? { ...cipher, favorite } : cipher)))
    await props.onToggleFavorite?.(id)
  }

  const openCreateDialog = () => {
    cipherDialogMode.set("create")
    cipherDialogId.set(null)
    isCipherDialogOpen.set(true)
  }

  const openEditDialog = (id?: string) => {
    const targetId = id ?? selectedItemId.get()
    cipherDialogMode.set("edit")
    cipherDialogId.set(targetId)
    isCipherDialogOpen.set(true)
  }

  const handleCipherSaved = (saved: CipherItem) => {
    const vaultItem = vaultItemFromCipher(saved)
    const existing = sourceItems()
    const index = existing.findIndex((item) => item.id === saved.id)
    const updated =
      index >= 0 ? existing.map((item) => (item.id === saved.id ? vaultItem : item)) : [vaultItem, ...existing]
    sourceItemsUpdate(updated)
    const existingCiphers = cipherItems.get()
    const cipherIndex = existingCiphers.findIndex((cipher) => cipher.id === saved.id)
    if (cipherIndex >= 0) {
      const updated = [...existingCiphers]
      updated[cipherIndex] = saved
      cipherItems.set(updated)
    } else {
      cipherItems.set([saved, ...existingCiphers])
    }
    selectedItemId.set(saved.id)
  }

  const handleCipherDeleted = async (id: string, hard: boolean): Promise<void> => {
    if (hard) {
      sourceItemsUpdate(sourceItems().filter((item) => item.id !== id))
      cipherItems.set(cipherItems.get().filter((cipher) => cipher.id !== id))
      if (selectedItemId.get() === id) selectedItemId.set(items().find((item) => item.id !== id)?.id ?? null)
      return
    }
    await cipherRefresh(id)
  }

  const updateCipher = (updated: CipherItem) => {
    handleCipherSaved(updated)
    selectedItemId.set(updated.id)
  }

  const cipherRefresh = async (id: string): Promise<void> => {
    const result = await adapter.get(id)
    if (!result.success) throw new Error(result.errorMessage)
    updateCipher(result.data)
  }

  const handleCipherDelete = async (id: string, hard: boolean): Promise<void> => {
    const result = hard ? await adapter.hardDelete(id) : await adapter.softDelete(id)
    if (!result.success) throw new Error(result.errorMessage)
    if (hard) {
      await handleCipherDeleted(id, true)
      return
    }
    await cipherRefresh(id)
  }

  const handleCipherRestore = async (id: string): Promise<void> => {
    const result = await adapter.restore(id)
    if (!result.success) throw new Error(result.errorMessage)
    updateCipher(result.data)
  }

  const handleCipherArchive = async (id: string, archived: boolean): Promise<void> => {
    const result = await adapter.archive(id, archived)
    if (!result.success) throw new Error(result.errorMessage)
    updateCipher(result.data)
  }

  const handleCipherClone = async (id: string): Promise<void> => {
    const result = await adapter.clone(id)
    if (!result.success) throw new Error(result.errorMessage)
    updateCipher(result.data)
  }

  const handleCipherShare = async (id: string, organizationId: string, collectionIds: string[]): Promise<void> => {
    const cipher =
      cipherItems.get().find((item) => item.id === id) ?? (selectedItemId.get() === id ? selectedCipherItem() : null)
    if (!cipher) throw new Error("Cipher not found.")
    const result = cipher.organizationId
      ? await adapter.updateCollections(id, collectionIds)
      : await adapter.share(id, organizationId, collectionIds, cipher)
    if (!result.success) throw new Error(result.errorMessage)
    updateCipher(result.data)
  }

  const handleCipherUploadAttachment = async (id: string, file: File): Promise<void> => {
    const result = await adapter.uploadAttachment(id, file, file.name)
    if (!result.success) throw new Error(result.errorMessage)
    updateCipher(result.data)
  }

  const handleCipherDeleteAttachment = async (id: string, attachmentId: string): Promise<void> => {
    const result = await adapter.deleteAttachment(id, attachmentId)
    if (!result.success) throw new Error(result.errorMessage)
    await cipherRefresh(id)
  }

  const cloneItem = (id: string) => {
    if (localItems) {
      const source = localItems.get().find((item) => item.id === id)
      if (!source) return
      const now = new Date()
      const formattedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
      const isPersonal = vaultItemOwnershipResolve(source) === "personal"
      const cloned: VaultItem = {
        ...source,
        id: `item-${Date.now()}`,
        title: `Clone - ${source.title}`,
        ownership: isPersonal ? "personal" : "organization",
        organizationId: isPersonal ? null : (source.organizationId ?? "organization-acme"),
        collectionIds: isPersonal ? [] : [...(source.collectionIds ?? ["collection-engineering"])],
        vault: isPersonal ? "Personal" : (source.vault ?? "Work"),
        favorite: false,
        deletedAt: null,
        deletedDate: null,
        customFields: source.customFields?.map((field) => ({ ...field })),
        createdAt: formattedDate,
        updatedAt: formattedDate,
      }
      localItems.set([...localItems.get(), cloned])
      selectItemAfterMutation(cloned.id, "detail")
      return
    }

    const cloneResult = vaultDemoStore.cloneItem(id)
    if (cloneResult.success) {
      selectItemAfterMutation(cloneResult.data.id, "detail")
    }
  }

  const selectItemAfterRemoval = (id: string) => {
    const remaining = filteredItems().filter((candidate) => candidate.id !== id)
    selectItemAfterMutation(
      remaining[0]?.id ?? null,
      activeMobileTab.get() === "detail" ? "list" : activeMobileTab.get(),
    )
  }

  const moveToTrash = (id: string) => {
    if (localItems) {
      const item = localItems.get().find((candidate) => candidate.id === id)
      if (!item) return
      const now = new Date().toISOString()
      const trashed: VaultItem = { ...item, deletedAt: now, deletedDate: now, favorite: false }
      localItems.set(localItems.get().map((candidate) => (candidate.id === id ? trashed : candidate)))
      selectItemAfterRemoval(id)
      return
    }

    const trashResult = vaultDemoStore.moveToTrash(id)
    if (!trashResult.success) return
    selectItemAfterRemoval(id)
  }

  const restoreItem = (id: string) => {
    if (props.onRestoreItem) {
      props.onRestoreItem(id)
    } else if (localItems) {
      localItems.set(
        localItems.get().map((item) => (item.id === id ? { ...item, deletedAt: null, deletedDate: null } : item)),
      )
    } else {
      vaultDemoStore.restoreItem(id)
    }

    selectItemAfterRemoval(id)
  }

  const permanentlyDeleteItem = (id: string) => {
    if (props.onPermanentlyDeleteItem) {
      props.onPermanentlyDeleteItem(id)
    } else if (localItems) {
      localItems.set(localItems.get().filter((item) => item.id !== id))
    } else {
      vaultDemoStore.permanentlyDeleteItem(id)
    }

    selectItemAfterRemoval(id)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (props.enableKeyboardWorkflows === false) return
    vaultKeyboardWorkflowHandle(event, {
      filteredItems,
      selectedItemId: selectedItemId.get,
      searchQuery: searchQuery.get,
      activeMobileTab: activeMobileTab.get,
      onSelectItem: selectItem,
      onClearSearch: clearSearch,
      onResetFilter: resetFilter,
      onSetMobileTab: activeMobileTab.set,
      searchInputElement: searchInputElement.get,
    })
  }

  createEffect(
    () =>
      isApiBacked &&
      props.loadItemsOnMount !== false &&
      (props.loadItemsWhen?.() ?? true) &&
      (props.adapter !== undefined || session.isUnlocked()),
    (shouldLoad) => {
      if (!shouldLoad || apiListRequested) return
      apiListRequested = true
      void adapter.list().then((result) => {
        if (!result.success) return
        cipherItems.set(result.data)
        apiItems.set(result.data.map(vaultItemFromCipher))
        localItems?.set(result.data.map(vaultItemFromCipher))
        const selectedId = selectedItemId.get()
        if (selectedId === null || !result.data.some((cipher) => cipher.id === selectedId)) {
          selectedItemId.set(result.data[0]?.id ?? null)
        }
        const detailId = result.data.some((cipher) => cipher.id === selectedId)
          ? selectedId
          : (result.data[0]?.id ?? null)
        if (detailId !== null) void cipherRefresh(detailId).catch(() => {})
      })
    },
  )

  let initialDetailLoadedId: string | null = null
  createEffect(
    () => {
      if (!isApiBacked || props.loadItemsOnMount !== false) return null
      const availableItems = items()
      const selectedId = selectedItemId.get()
      return availableItems.some((item) => item.id === selectedId) ? selectedId : (availableItems[0]?.id ?? null)
    },
    (detailId) => {
      if (detailId === null || initialDetailLoadedId === detailId) return
      initialDetailLoadedId = detailId
      if (untrack(selectedItemId.get) !== detailId) {
        queueMicrotask(() => {
          selectedItemId.set(detailId)
          activeMobileTab.set("detail")
          props.onSelectItem?.(detailId)
        })
      }
      void cipherRefresh(detailId).catch(() => {})
    },
  )

  onSettled(() => {
    if (typeof document !== "undefined" && props.enableKeyboardWorkflows !== false) {
      document.addEventListener("keydown", handleKeyDown)
    }
  })

  onCleanup(() => {
    if (typeof document !== "undefined") document.removeEventListener("keydown", handleKeyDown)
  })

  const isCipherDialogOpen = createSignalObject(false)
  const cipherDialogMode = createSignalObject<CipherDialogMode>("create")
  const cipherDialogId = createSignalObject<string | null>(null)
  const cipherDialog = cipherDialogStateCreate({
    adapter,
    cipherId: cipherDialogId.get,
    mode: cipherDialogMode.get,
    onDeleted: handleCipherDeleted,
    onSaved: handleCipherSaved,
    openSignal: isCipherDialogOpen,
    syncUrl: props.enableUrlSync,
    pathname: props.pathname,
    search: props.search,
    hash: props.hash,
    navigateReplace: props.navigateReplace,
  })

  return {
    items,
    navigationItems,
    folders,
    collections,
    filteredItems,
    selectedItem,
    selectedCipherItem,
    itemToEdit,
    formMode: formMode.get,
    initialAddCategory,
    selectedVault: selectedVault.get,
    selectedCategory: selectedCategory.get,
    selectedFolder: selectedFolder.get,
    selectedCollection: selectedCollection.get,
    searchQuery: searchQuery.get,
    selectedItemId: selectedItemId.get,
    selectedSort: selectedSort.get,
    selectedSortSignal: sortSignal,
    selectSort,
    activeMobileTab: activeMobileTab.get,
    setMobileTab: activeMobileTab.set,
    setSearchInputElement: searchInputElement.set,
    selectVault,
    selectCategory,
    selectFolder,
    selectCollection,
    selectItem,
    setSearchQuery,
    clearSearch,
    resetFilter,
    startAdd,
    startEdit,
    cancelForm,
    saveItem,
    cloneItem,
    moveToTrash,
    restoreItem,
    permanentlyDeleteItem,
    toggleFavorite,
    isApiBacked,
    isCipherDialogOpen,
    cipherDialogMode,
    cipherDialogId: cipherDialogId.get,
    openCreateDialog,
    openEditDialog,
    handleCipherSaved,
    handleCipherDeleted,
    handleCipherDelete,
    handleCipherRestore,
    handleCipherArchive,
    handleCipherClone,
    handleCipherShare,
    handleCipherUploadAttachment,
    handleCipherDeleteAttachment,
    refreshItem: cipherRefresh,
    cipherDialog,
    copyToClipboard: adapter.copyToClipboard,
    fillAvailable: props.fillAvailable,
    onFill: props.onFill,
  }
}
