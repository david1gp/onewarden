import { ExtensionPopupView } from "./ExtensionPopupView.jsx"
import { type ExtensionPopupAppOptions, extensionPopupAppStateCreate } from "./extensionPopupAppStateCreate.js"
import { type JSX } from "@solidjs/web"

export interface ExtensionPopupAppProps {
  options?: ExtensionPopupAppOptions
}

export function ExtensionPopupApp(props: ExtensionPopupAppProps): JSX.Element {
  const state = extensionPopupAppStateCreate(props.options)
  return (
    <ExtensionPopupView
      model={state.model()}
      commands={state.commands}
      generatorPreferences={state.generatorPreferences}
      generatorPreferencesLoaded={state.generatorPreferencesLoaded}
      onGeneratorPreferencesChange={state.onGeneratorPreferencesChange}
      initialPane={state.popupPane}
      initialPaneLoaded={state.popupPaneLoaded}
      onPaneChange={state.onPopupPaneChange}
    />
  )
}
