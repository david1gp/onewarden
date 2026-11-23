import { expect, test } from "bun:test"
import { createRoot, createSignal, flush } from "solid-js"
import { vaultEntryFaviconStateCreate } from "../../../src/web/demo/vaultEntryFaviconStateCreate.js"

test("vaultEntryFaviconStateCreate exposes the resolved path and hides the category icon once loaded", () => {
  createRoot((dispose) => {
    const state = vaultEntryFaviconStateCreate({
      url: () => "https://Example.com/login",
      categoryIcon: () => "M0 0",
    })

    expect(state.faviconPath()).toBe("/icons/example.com/icon.png?fallback=error")
    expect(state.isLoaded()).toBe(false)

    return () => {
      state.markLoaded(state.faviconImage()!)
      flush()
      expect(state.isLoaded()).toBe(true)

      dispose()
      flush()
    }
  })()
})

test("vaultEntryFaviconStateCreate requests no favicon for missing or unsupported URLs", () => {
  createRoot((dispose) => {
    const [url, setUrl] = createSignal<string | undefined>(undefined)
    const state = vaultEntryFaviconStateCreate({ url, categoryIcon: () => "M0 0" })

    expect(state.faviconPath()).toBeNull()

    return () => {
      setUrl("ssh://bastion.example.net:2222")
      flush()
      expect(state.faviconPath()).toBeNull()
      expect(state.isLoaded()).toBe(false)

      dispose()
      flush()
    }
  })()
})

test("vaultEntryFaviconStateCreate falls back on error and resets when the URL changes", () => {
  createRoot((dispose) => {
    const [url, setUrl] = createSignal<string | undefined>("https://example.com")
    const state = vaultEntryFaviconStateCreate({ url, categoryIcon: () => "M0 0" })

    return () => {
      state.markLoaded(state.faviconImage()!)
      flush()
      state.markFailed(state.faviconImage()!)
      flush()
      expect(state.faviconPath()).toBeNull()
      expect(state.isLoaded()).toBe(false)

      setUrl("https://other.example.com/login")
      flush()
      expect(state.faviconPath()).toBe("/icons/other.example.com/icon.png?fallback=error")
      expect(state.isLoaded()).toBe(false)

      dispose()
      flush()
    }
  })()
})

test("vaultEntryFaviconStateCreate ignores events from a previous image", () => {
  createRoot((dispose) => {
    const [url, setUrl] = createSignal<string | undefined>("https://example.com")
    const state = vaultEntryFaviconStateCreate({ url, categoryIcon: () => "M0 0" })
    const previousImage = state.faviconImage()!
    const currentPath = "/icons/other.example.com/icon.png?fallback=error"

    return () => {
      setUrl("https://other.example.com/login")
      flush()
      state.markFailed(previousImage)
      flush()
      state.markLoaded(previousImage)
      flush()

      expect(state.faviconPath()).toBe(currentPath)
      expect(state.isLoaded()).toBe(false)

      state.markLoaded(state.faviconImage()!)
      flush()
      expect(state.isLoaded()).toBe(true)

      state.markFailed(previousImage)
      flush()
      expect(state.faviconPath()).toBe(currentPath)
      expect(state.isLoaded()).toBe(true)

      dispose()
      flush()
    }
  })()
})

test("vaultEntryFaviconStateCreate ignores a detached first A image load after A to B to A", () => {
  createRoot((dispose) => {
    const [url, setUrl] = createSignal<string | undefined>("https://example.com")
    const state = vaultEntryFaviconStateCreate({ url, categoryIcon: () => "M0 0" })
    const firstA = state.faviconImage()!

    return () => {
      setUrl("https://other.example.com")
      flush()
      setUrl("https://example.com")
      flush()
      const secondA = state.faviconImage()!

      expect(secondA).not.toBe(firstA)
      state.markLoaded(firstA)
      flush()

      expect(state.faviconPath()).toBe(firstA.path)
      expect(state.isLoaded()).toBe(false)

      state.markLoaded(secondA)
      flush()
      expect(state.isLoaded()).toBe(true)

      dispose()
      flush()
    }
  })()
})

test("vaultEntryFaviconStateCreate ignores a detached first A image error after A to B to A", () => {
  createRoot((dispose) => {
    const [url, setUrl] = createSignal<string | undefined>("https://example.com")
    const state = vaultEntryFaviconStateCreate({ url, categoryIcon: () => "M0 0" })
    const firstA = state.faviconImage()!

    return () => {
      setUrl("https://other.example.com")
      flush()
      setUrl("https://example.com")
      flush()
      const secondA = state.faviconImage()!

      expect(secondA).not.toBe(firstA)
      state.markFailed(firstA)
      flush()

      expect(state.faviconPath()).toBe(firstA.path)
      expect(state.isLoaded()).toBe(false)

      state.markLoaded(secondA)
      flush()
      expect(state.isLoaded()).toBe(true)

      dispose()
      flush()
    }
  })()
})
