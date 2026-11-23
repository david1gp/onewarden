import { flush } from "solid-js"
import { expect, test } from "bun:test"
import { cipherItemFromDemo } from "../../../src/web/ciphers/model/cipherItemFromDemo.js"
import { webCipherPresentationAdapterCreate } from "../../../src/web/ciphers/actions/webCipherPresentationAdapterCreate.js"
import type { VaultItem } from "../../../src/web/demo/vaultItemSchema.js"
import { vaultWorkspaceStateCreate } from "../../../src/web/demo/vaultWorkspaceStateCreate.js"

const selectedItemId = "item-github-enterprise"

test("vault workspace hides detail when vault, category, folder, or search filters exclude the selection", () => {
  const filterSelections = [
    (state: ReturnType<typeof vaultWorkspaceStateCreate>) => state.selectVault("personal"),
    (state: ReturnType<typeof vaultWorkspaceStateCreate>) => state.selectCategory("secureNote"),
    (state: ReturnType<typeof vaultWorkspaceStateCreate>) => state.selectFolder("Personal"),
    (state: ReturnType<typeof vaultWorkspaceStateCreate>) => state.setSearchQuery("AWS"),
  ]

  for (const applyFilter of filterSelections) {
    const state = vaultWorkspaceStateCreate({ defaultSelectedId: selectedItemId })

    expect(state.selectedItem()?.id).toBe(selectedItemId)
    applyFilter(state)
    flush()
    expect(state.filteredItems().some((item) => item.id === selectedItemId)).toBe(false)
    expect(state.selectedItem()).toBeNull()
  }
})

test("vault workspace keeps detail when the selection remains in the filtered list", () => {
  const state = vaultWorkspaceStateCreate({ defaultSelectedId: selectedItemId })

  state.selectVault("organization")
  flush()

  expect(state.filteredItems().some((item) => item.id === selectedItemId)).toBe(true)
  expect(state.selectedItem()?.id).toBe(selectedItemId)
})

function alignedItemCreate(overrides: Record<string, unknown>): VaultItem {
  return {
    id: "demo-item",
    title: "Demo item",
    category: "login",
    ownership: "personal",
    organizationId: null,
    collectionIds: [],
    folderId: null,
    vault: "Personal",
    favorite: false,
    deletedAt: null,
    deletedDate: null,
    createdAt: "2026-08-29T00:00:00.000Z",
    updatedAt: "2026-08-29T00:00:00.000Z",
    ...overrides,
  } as unknown as VaultItem
}

test("vault workspace favorites contain only eligible personal items and remain after filter changes", () => {
  const state = vaultWorkspaceStateCreate({
    initialItems: [
      alignedItemCreate({ id: "personal-favorite", favorite: true }),
      alignedItemCreate({ id: "personal-saved", favorite: false }),
      alignedItemCreate({
        id: "organization-favorite",
        ownership: "organization",
        organizationId: "organization-acme",
        collectionIds: ["collection-engineering"],
        favorite: true,
      }),
    ],
  })

  state.toggleFavorite("personal-saved")
  flush()
  state.selectCategory("favorites")
  flush()
  expect(state.filteredItems().map((item) => item.id)).toEqual(["personal-favorite", "personal-saved"])

  state.resetFilter()
  flush()
  state.selectCategory("favorites")
  flush()
  expect(state.filteredItems().map((item) => item.id)).toEqual(["personal-favorite", "personal-saved"])
})

test("vault workspace excludes soft-deleted items from active lists", () => {
  const state = vaultWorkspaceStateCreate({
    initialItems: [
      alignedItemCreate({ id: "active-item" }),
      alignedItemCreate({ id: "trashed-item", deletedAt: "2026-08-29T00:00:00.000Z" }),
    ],
  })

  expect(state.filteredItems().map((item) => item.id)).toEqual(["active-item"])
})

test("vault workspace resetFilter resets all active filters", () => {
  const state = vaultWorkspaceStateCreate({ defaultSelectedId: selectedItemId })

  state.selectVault("personal")
  flush()
  state.setSearchQuery("test")
  flush()
  expect(state.selectedVault()).toBe("personal")
  expect(state.searchQuery()).toBe("test")

  state.resetFilter()
  flush()
  expect(state.selectedVault()).toBe("all")
  expect(state.selectedCategory()).toBe("all")
  expect(state.selectedFolder()).toBeNull()
  expect(state.selectedCollection()).toBeNull()
  expect(state.searchQuery()).toBe("")
})

test("vault workspace toggles favorite on items", () => {
  const favoriteId = "item-proton-mail"
  const state = vaultWorkspaceStateCreate({ defaultSelectedId: favoriteId })
  const initialFav = state.items().find((item) => item.id === favoriteId)?.favorite

  state.toggleFavorite(favoriteId)
  flush()
  const updatedFav = state.items().find((item) => item.id === favoriteId)?.favorite
  expect(updatedFav).toBe(!initialFav)
})

test("vault workspace moves selection to the current-list replacement after demo item actions", () => {
  const activeItems = [
    alignedItemCreate({ id: "action-source", title: "Action source" }),
    alignedItemCreate({ id: "action-next", title: "Action next" }),
  ]
  const trashedItems = [
    alignedItemCreate({ id: "trash-source", title: "Trash source", deletedAt: "2026-08-29T00:00:00.000Z" }),
    alignedItemCreate({ id: "trash-next", title: "Trash next", deletedAt: "2026-08-29T00:00:00.000Z" }),
  ]

  const cloneState = vaultWorkspaceStateCreate({ initialItems: activeItems, defaultSelectedId: "action-source" })
  cloneState.cloneItem("action-source")
  flush()
  expect(cloneState.selectedItem()?.title).toBe("Clone - Action source")
  expect(cloneState.activeMobileTab()).toBe("detail")

  const trashState = vaultWorkspaceStateCreate({ initialItems: activeItems, defaultSelectedId: "action-source" })
  trashState.moveToTrash("action-source")
  flush()
  expect(trashState.selectedItem()?.id).toBe("action-next")
  expect(trashState.activeMobileTab()).toBe("list")

  const restoreState = vaultWorkspaceStateCreate({
    initialItems: trashedItems,
    defaultCategory: "trash",
    defaultSelectedId: "trash-source",
  })
  restoreState.restoreItem("trash-source")
  flush()
  expect(restoreState.selectedItem()?.id).toBe("trash-next")

  const deleteState = vaultWorkspaceStateCreate({
    initialItems: trashedItems,
    defaultCategory: "trash",
    defaultSelectedId: "trash-source",
  })
  deleteState.permanentlyDeleteItem("trash-source")
  flush()
  expect(deleteState.selectedItem()?.id).toBe("trash-next")
})

test("api-backed injected workspace propagates cipher mutations to its item owner", async () => {
  let items = [alignedItemCreate({ id: "existing-item" })]
  const state = vaultWorkspaceStateCreate({
    adapter: webCipherPresentationAdapterCreate(),
    apiBacked: true,
    items: () => items,
    loadItemsOnMount: false,
    onItemsChange: (next) => {
      items = [...next]
    },
  })
  const saved = cipherItemFromDemo(alignedItemCreate({ id: "saved-item", title: "Saved item" }))

  state.handleCipherSaved(saved)
  flush()
  expect(state.items().map((item) => item.id)).toEqual(["saved-item", "existing-item"])
  expect(items.map((item) => item.id)).toEqual(["saved-item", "existing-item"])

  await state.handleCipherDeleted("saved-item", true)
  expect(state.items().map((item) => item.id)).toEqual(["existing-item"])
  expect(items.map((item) => item.id)).toEqual(["existing-item"])
})
