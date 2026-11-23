import { ExtensionFullWindowView } from "./ExtensionFullWindowView.jsx"
import {
  type ExtensionFullWindowAppOptions,
  extensionFullWindowAppStateCreate,
} from "./extensionFullWindowAppStateCreate.js"
import { type JSX } from "@solidjs/web"

export interface ExtensionFullWindowAppProps {
  options?: ExtensionFullWindowAppOptions
}

export function ExtensionFullWindowApp(props: ExtensionFullWindowAppProps): JSX.Element {
  const state = extensionFullWindowAppStateCreate(props.options)
  return (
    <ExtensionFullWindowView
      model={state.model}
      commands={state.commands}
      cipherAdapter={state.cipherAdapter}
      generatorPreferences={state.generatorPreferences}
      generatorPreferencesLoaded={state.generatorPreferencesLoaded}
      onGeneratorPreferencesChange={state.onGeneratorPreferencesChange}
      vaultSort={state.vaultSort}
      vaultSortLoaded={state.vaultSortLoaded}
      onVaultSortChange={state.onVaultSortChange}
    />
  )
}
