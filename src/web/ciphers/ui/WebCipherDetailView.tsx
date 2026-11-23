import { CipherDetailView } from "./CipherDetailView.jsx"
import { type CipherDetailViewStateProps, cipherDetailViewStateCreate } from "./cipherDetailViewStateCreate.js"
import { type JSX } from "@solidjs/web"

export function WebCipherDetailView(props: CipherDetailViewStateProps): JSX.Element {
  const state = cipherDetailViewStateCreate(props)

  return <CipherDetailView state={state} />
}
