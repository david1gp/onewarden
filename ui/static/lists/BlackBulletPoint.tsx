import { type ComponentProps } from "@solidjs/web"
import { omit } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"

export interface BlackBulletPointProps extends ComponentProps<"span"> {}

export function BlackBulletPoint(p: BlackBulletPointProps) {
  const rest = omit(p, "class")
  return (
    <span
      class={classMerge("text-sm select-none", "mt-1.5 mr-1.5", "text-black dark:text-white", p.class)}
      style={{ "font-size": "0.5rem" }}
      aria-hidden="true"
      {...rest}
    >
      ●
    </span>
  )
}
