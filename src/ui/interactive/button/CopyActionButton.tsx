import { mdiCheck } from "@adaptive-ds/mdi/mdiCheck.js"
import { mdiContentCopy } from "@adaptive-ds/mdi/mdiContentCopy.js"
import { ButtonIcon } from "#ui/interactive/button/ButtonIcon.jsx"
import type { ButtonVariant } from "#ui/interactive/button/buttonCva.js"

export interface CopyActionButtonProps {
  variant?: ButtonVariant
  isCopied?: boolean
  disabled?: boolean
  onCopy?: () => void
  label?: string
  copiedLabel?: string
  ariaLabel?: string
  copiedAriaLabel?: string
  class?: string
  iconClass?: string
}

export function CopyActionButton(p: CopyActionButtonProps) {
  const label = () => (p.isCopied ? (p.copiedLabel ?? p.label) : p.label)
  const ariaLabel = () => (p.isCopied ? (p.copiedAriaLabel ?? p.ariaLabel) : p.ariaLabel)
  return (
    <ButtonIcon
      type="button"
      variant={p.variant ?? "subtle"}
      class={p.class}
      icon={p.isCopied ? mdiCheck : mdiContentCopy}
      iconClass={p.iconClass}
      disabled={p.disabled}
      aria-label={ariaLabel()}
      onClick={() => p.onCopy?.()}
    >
      {label()}
    </ButtonIcon>
  )
}
