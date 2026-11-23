import { WebCipherDetailView } from "../ciphers/ui/WebCipherDetailView.jsx"
import { type VaultEntryDetailStateProps, vaultEntryDetailStateCreate } from "./vaultEntryDetailStateCreate.js"
import { type JSX } from "@solidjs/web"

export function VaultEntryDetail(props: VaultEntryDetailStateProps): JSX.Element {
  const state = vaultEntryDetailStateCreate(props)

  return (
    <WebCipherDetailView
      item={state.cipherItem}
      collections={state.collections}
      actions={{
        copyToClipboard: (value) => props.copyToClipboard(value),
        toggleFavorite: state.toggleFavorite,
        delete: state.deleteItem ?? (() => undefined),
        restore: state.restoreItem ?? (() => undefined),
        archive: state.archiveItem ?? (() => undefined),
        clone: state.cloneItem,
        share: state.shareItem ?? (() => undefined),
        uploadAttachment: state.uploadAttachment ?? (() => undefined),
        deleteAttachment: state.deleteAttachment ?? (() => undefined),
      }}
      onEdit={state.editItem}
      fillAvailable={state.fillAvailable}
      onFill={(id) => {
        const item = state.cipherItem()
        if (item?.id === id) props.onFill?.(item)
      }}
    />
  )
}
