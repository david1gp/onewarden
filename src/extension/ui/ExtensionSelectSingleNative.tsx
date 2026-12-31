import { type ComponentProps } from "@solidjs/web"
import { SelectSingleNative } from "#ui/input/select/SelectSingleNative.jsx"
import { classMerge } from "#ui/utils/classMerge.js"

export function ExtensionSelectSingleNative(p: ComponentProps<typeof SelectSingleNative>) {
  return <SelectSingleNative {...p} class={classMerge("extension-select-control", p.class)} />
}
