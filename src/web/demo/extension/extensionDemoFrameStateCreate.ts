import { untrack } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"

export function extensionDemoFrameStateCreate(initialTheme: () => "light" | "dark") {
  const themeSignal = createSignalObject<"light" | "dark">(untrack(initialTheme))

  return {
    theme: themeSignal.get,
    themeSet: themeSignal.set,
  }
}
