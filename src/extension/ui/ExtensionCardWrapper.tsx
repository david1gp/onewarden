import { type ComponentProps } from "@solidjs/web"
import { CardWrapper } from "#ui/static/card/CardWrapper.jsx"
import { classMerge } from "#ui/utils/classMerge.js"

export function ExtensionCardWrapper(p: ComponentProps<typeof CardWrapper>) {
  return <CardWrapper {...p} class={classMerge("extension-card-surface", p.class)} />
}
