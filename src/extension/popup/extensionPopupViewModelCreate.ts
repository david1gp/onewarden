import { extensionPopupStatus } from "./ExtensionPopupStatus.js"
import type { ExtensionPopupViewModel } from "./ExtensionPopupViewModel.js"

export function extensionPopupViewModelCreate(
  overrides: Partial<ExtensionPopupViewModel> = {},
): ExtensionPopupViewModel {
  return {
    status: extensionPopupStatus.loading,
    hostname: null,
    logins: [],
    errorMessage: null,
    busy: false,
    copiedFieldKey: null,
    fillAvailable: false,
    biometricStatus: null,
    ...overrides,
  }
}
