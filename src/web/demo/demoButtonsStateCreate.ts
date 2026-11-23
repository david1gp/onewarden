import { createSignalObject } from "#ui/utils/createSignalObject.js"

export function demoButtonsStateCreate() {
  const copiedAction = createSignalObject<"labeled" | "compact" | undefined>(undefined)
  const copyError = createSignalObject(false)

  async function sampleCopy(action: "labeled" | "compact") {
    try {
      await navigator.clipboard.writeText("OneWarden demo sample")
      copiedAction.set(action)
      copyError.set(false)
    } catch {
      copiedAction.set(undefined)
      copyError.set(true)
    }
  }

  return {
    isCopied: (action: "labeled" | "compact") => copiedAction.get() === action,
    copyError: copyError.get,
    sampleCopy,
  }
}
