import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"

export interface LabeledValueRowProps {
  label: JSX.Element
  value: JSX.Element
  action?: JSX.Element
  class?: string
  labelClass?: string
  valueClass?: string
  actionClass?: string
}

const rowLayoutClass = "flex items-center justify-between"
const valueContentLayoutClass = "min-w-0 flex-1"
const actionLayoutClass = "flex shrink-0 items-center"

export function LabeledValueRow(p: LabeledValueRowProps) {
  return (
    <div class={classMerge(rowLayoutClass, p.class)}>
      <div class={valueContentLayoutClass}>
        <div class={p.labelClass}>{p.label}</div>
        <div class={p.valueClass}>{p.value}</div>
      </div>
      <Show when={p.action !== undefined}>
        <div class={classMerge(actionLayoutClass, p.actionClass)}>{p.action}</div>
      </Show>
    </div>
  )
}
