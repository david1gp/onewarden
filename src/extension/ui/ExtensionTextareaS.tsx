import { TextareaS } from "#ui/input/textarea/TextareaS.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { type ComponentProps } from "@solidjs/web"

/** Extension-themed signal-bound textarea. */
export function ExtensionTextareaS(p: ComponentProps<typeof TextareaS>) {
  return <TextareaS {...p} class={classMerge("extension-textarea-control", p.class)} />
}
