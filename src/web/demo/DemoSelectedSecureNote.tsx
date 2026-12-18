import { type JSX } from "@solidjs/web"
import { DemoSelectedVaultItem } from "./DemoSelectedVaultItem.jsx"
import { pageNameDemo } from "./demo_url/pageNameDemo.js"
import { demoSelectedSecureNoteStateCreate } from "./demoSelectedSecureNoteStateCreate.js"
import type { VaultDemoHeaderProps } from "./vaultDemoHeaderStateCreate.js"

export function DemoSelectedSecureNote(props: Pick<VaultDemoHeaderProps, "navigate"> = {}): JSX.Element {
  const state = demoSelectedSecureNoteStateCreate()

  return (
    <DemoSelectedVaultItem
      currentDemo={pageNameDemo.secureNote}
      title="Selected Secure Note"
      selected={state}
      navigate={props.navigate}
    />
  )
}
