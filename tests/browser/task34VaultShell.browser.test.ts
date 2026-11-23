import { expect, test } from "@playwright/test"
import {
  browserAuthenticatedSessionSetup,
  browserAuthenticatedSessionUnlock,
} from "./helpers/browserAuthenticatedSessionSetup.js"
import { vaultBrowserMockDataCreate } from "./helpers/vaultBrowserMockDataCreate.js"

test.describe("task 34 vault shell and navigation UI", () => {
  test("serves direct SPA demo entry points", async ({ page }) => {
    test.slow()
    const demoRoutes = [
      "/demo",
      "/demo/all",
      "/demo/login",
      "/demo/secure-note",
      "/demo/credit-card",
      "/demo/identity",
      "/demo/empty",
      "/demo/trash",
      "/demo/locked",
    ]

    for (const path of demoRoutes) {
      const response = await page.goto(path)
      expect(response?.status(), `${path} should serve the SPA`).not.toBe(404)
      await expect(page.locator("#root")).not.toBeEmpty({ timeout: 15_000 })
    }
  })

  test("filters by vault, category, folders, and favorites", async ({ page }) => {
    await page.goto("/demo/all")

    await expect(page.getByRole("heading", { level: 2, name: /GitHub Enterprise/i })).toBeVisible()
    const itemList = page.getByRole("list", { name: "Vault Credentials" })
    const itemButton = (name: RegExp) => itemList.getByRole("button", { name })

    // Select My Vault
    const nav = page.getByRole("navigation", { name: "Vault Navigation" })
    await nav.getByRole("button", { name: /^My Vault\s+\d+$/ }).click()
    await expect(itemButton(/ProtonMail Secure Mailbox/i)).toBeVisible()
    await expect(itemButton(/AWS Console - Root Admin/i)).not.toBeVisible()

    // Select organization vault
    await nav.getByRole("button", { name: /^Acme Corporation\s+\d+$/ }).click()
    await expect(itemButton(/GitHub Enterprise/i)).toBeVisible()

    // Select Favorites
    await nav.getByRole("button", { name: /^Favorites\s+\d+$/ }).click()
    await expect(itemButton(/ProtonMail Secure Mailbox/i)).toBeVisible()

    // Select All Items again
    await nav.getByRole("button", { name: /^All Items\s+\d+$/ }).click()
    await expect(itemButton(/GitHub Enterprise/i)).toBeVisible()
    await expect(itemButton(/AWS Console - Root Admin/i)).toBeVisible()
  })

  test("supports search input, keyboard workflow, and item selection", async ({ page }) => {
    await page.goto("/demo/all")

    // Wait for the lazy vault route to render before sending a global shortcut.
    const searchInput = page.getByRole("searchbox")
    await expect(searchInput).toBeVisible()
    await page.keyboard.press("/")
    await expect(searchInput).toBeFocused()

    // Type query
    await searchInput.fill("AWS")
    const itemList = page.getByRole("list", { name: "Vault Credentials" })
    await expect(itemList.getByRole("button", { name: /AWS Console - Root Admin/i })).toBeVisible()
    await expect(itemList.getByRole("button", { name: /GitHub Enterprise/i })).not.toBeVisible()

    // Press Escape to clear search
    await page.keyboard.press("Escape")
    await expect(searchInput).toHaveValue("")
    await expect(itemList.getByRole("button", { name: /GitHub Enterprise/i })).toBeVisible()

    // Arrow navigation
    await page.keyboard.press("ArrowDown")
    const selectedItem = itemList.locator('button[aria-current="true"]')
    await expect(selectedItem).toHaveCount(1)
    await expect(selectedItem).toBeVisible()
    await expect(page.getByRole("heading", { level: 2 })).toBeVisible()
  })

  test("manages named collection options for the selected demo login", async ({ page }) => {
    await page.goto("/demo/login")

    await page.getByTitle("Manage Collections").click()
    const dialog = page.getByRole("dialog", { name: "Manage Collections" })
    const engineering = dialog.getByRole("option", { name: "Engineering" })

    await expect(engineering).toBeVisible()
    await expect(dialog.getByRole("option", { name: "Infrastructure" })).toBeVisible()
    await expect(dialog.getByRole("option", { name: "Finance" })).toBeVisible()

    await engineering.click()
    await dialog.getByRole("button", { name: "Update Collections" }).click()
    await expect(dialog.getByText("At least one Collection ID is required.")).toBeVisible()
  })

  test("renders empty state with accessible structure on /demo/empty", async ({ page }) => {
    await page.goto("/demo/empty")

    await expect(page.getByText("No matching items")).toBeVisible()
    await expect(page.getByText("No Cipher Selected")).toBeVisible()
    await expect(page.getByRole("button", { name: "Clear filters" })).toBeVisible()
  })

  test("scrolls the /demo directory with an ordinary wheel event", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 })
    await page.goto("/demo")
    await expect(page.getByRole("heading", { level: 1, name: "OneWarden UI Demo Directory" })).toBeVisible()

    const directory = page.locator("#root > div").filter({
      has: page.getByRole("heading", { level: 1, name: "OneWarden UI Demo Directory" }),
    })
    await expect(directory).toHaveCount(1)
    const initialDocumentSize = await page.evaluate(() => ({
      clientHeight: document.documentElement.clientHeight,
      scrollHeight: document.documentElement.scrollHeight,
      scrollY: window.scrollY,
    }))
    expect(initialDocumentSize.scrollHeight).toBeGreaterThan(initialDocumentSize.clientHeight)
    expect(initialDocumentSize.scrollY).toBe(0)

    await directory.hover()
    await page.mouse.wheel(0, 500)

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    await expect.poll(() => directory.evaluate((element) => element.scrollTop)).toBe(0)
  })

  test("handles locked vault unlocking and relocking on /demo/locked", async ({ page }) => {
    await page.goto("/demo/locked")

    await expect(page.getByRole("heading", { level: 2, name: "Vault is Locked" })).toBeVisible()
    await expect(page.getByLabel("Master Password")).toBeVisible()

    // Unlock
    await page.getByLabel("Master Password").fill("demo-master-password")
    await page.getByRole("button", { name: "Unlock Vault" }).click()
    await expect(page.getByText("Vault Decrypted & Unlocked")).toBeVisible()
    await expect(page.getByRole("heading", { level: 2, name: "GitHub Enterprise" })).toBeVisible()

    // Re-lock
    await page.getByRole("button", { name: "Re-lock Vault" }).click()
    await expect(page.getByRole("heading", { level: 2, name: "Vault is Locked" })).toBeVisible()
  })

  test("supports responsive mobile tab switching without overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/demo/all")

    await expect(page.getByRole("button", { name: /^Items/ })).toBeVisible()
    const mobileTabs = page.getByRole("navigation", { name: "Vault sections" })
    await expect(mobileTabs.getByRole("button", { name: "Vaults", exact: true })).toBeVisible()
    await expect(mobileTabs.getByRole("button", { name: "Items", exact: false })).toBeVisible()
    await expect(mobileTabs.getByRole("button", { name: "Details", exact: true })).toBeVisible()

    // Switch to Vaults tab
    await mobileTabs.getByRole("button", { name: "Vaults", exact: true }).click()
    const nav = page.getByRole("navigation", { name: "Vault Navigation" })
    await expect(nav.getByText("Alex Rivera", { exact: true })).toBeVisible()

    // Switch to Items tab
    await page.getByRole("button", { name: /^Items/ }).click()
    await expect(
      page.getByRole("list", { name: "Vault Credentials" }).getByRole("button", { name: /^GitHub Enterprise/ }),
    ).toBeVisible()

    // Switch to Details tab
    await mobileTabs.getByRole("button", { name: "Details", exact: true }).click()
    await expect(page.getByRole("heading", { level: 2, name: "GitHub Enterprise" })).toBeVisible()

    // Check no horizontal scroll overflow
    const viewportState = await page.locator("body").evaluate((body) => ({
      scrollWidth: body.scrollWidth,
      clientWidth: body.clientWidth,
    }))
    expect(viewportState.scrollWidth).toBeLessThanOrEqual(viewportState.clientWidth)
  })

  test("bounds the desktop workspace and scrolls each vault column independently", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 })
    for (const path of ["/demo/login", "/demo/all", "/demo/trash", "/demo/locked"]) {
      await page.goto(path)

      const documentSize = await page.evaluate(() => ({
        clientHeight: document.documentElement.clientHeight,
        scrollHeight: document.documentElement.scrollHeight,
      }))
      expect(documentSize.scrollHeight, `${path} should not scroll the document`).toBeLessThanOrEqual(
        documentSize.clientHeight,
      )
    }

    await page.goto("/demo/login")
    for (const columnId of ["vault-navigation-column", "vault-items-column", "vault-detail-column"]) {
      const scrollOwner = page.locator(`#${columnId} .overflow-y-auto`)
      await expect(scrollOwner).toHaveCount(1)
      await expect.poll(() => scrollOwner.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)

      await scrollOwner.hover()
      await page.mouse.wheel(0, 500)
      await expect.poll(() => scrollOwner.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
    }
  })

  test("syncs live vault data from mocked API on root vault shell", async ({ page }) => {
    const mockSyncData = vaultBrowserMockDataCreate()

    await browserAuthenticatedSessionSetup(page)

    await page.route("**/api/sync", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockSyncData),
      })
    })

    await page.goto("/")
    await browserAuthenticatedSessionUnlock(page)
    await expect(page.getByRole("heading", { level: 1, name: "OneWarden" })).toBeVisible()

    // Trigger sync
    const syncButton = page.getByRole("banner").getByRole("button", { name: "Sync", exact: true })
    await expect(syncButton).toBeVisible()
    await expect(syncButton).toBeEnabled()
    await syncButton.click()
    await expect(page.getByRole("list", { name: "Vault Credentials" })).toBeVisible()
    await expect(page.getByRole("button", { name: /AWS Production Console/i })).toBeVisible()
    await expect(page.getByRole("contentinfo")).toHaveCount(0)
    await expect(page.getByText("End-to-End Encrypted", { exact: true })).toHaveCount(0)
  })
})
