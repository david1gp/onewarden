import { CipherDialogView } from "./CipherDialogView.jsx"
import { type CipherDialogStateProps, cipherDialogStateCreate } from "./cipherDialogStateCreate.js"
import { type JSX } from "@solidjs/web"

export function CipherDialog(props: CipherDialogStateProps): JSX.Element {
  const state = cipherDialogStateCreate(props)

  return <CipherDialogView state={state} />
}
