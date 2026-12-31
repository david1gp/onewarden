import { type ComponentProps } from "@solidjs/web"
import { SwitchSingle } from "#ui/input/switch/SwitchSingle.jsx"
import { classMerge } from "#ui/utils/classMerge.js"

export function ExtensionSwitchSingle(p: ComponentProps<typeof SwitchSingle>) {
  return <SwitchSingle {...p} class={classMerge("extension-switch-control", p.class)} />
}
