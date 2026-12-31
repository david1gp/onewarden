import { type ComponentProps } from "@solidjs/web"
import { omit } from "solid-js"
import { classesTextLink } from "#ui/classes/classesTextLink.js"
import { classMerge } from "#ui/utils/classMerge.js"

export interface BlueBulletPointProps extends ComponentProps<"span"> {}

export function BlueBulletPoint(p: BlueBulletPointProps) {
  const rest = omit(p, "class")
  return (
    <span
      class={classMerge("text-sm select-none", "mr-1 mt-1.5", classesTextLink, p.class)}
      style={{ "font-size": "0.5rem" }}
      aria-hidden="true"
      {...rest}
    >
      ●
    </span>
  )
}
