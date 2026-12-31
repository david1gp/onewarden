import type { ExtensionLogin } from "../ExtensionLogin.js"
import { extensionLoginSearchMatch } from "../extensionLoginSearchMatch.js"

export function extensionPopupLoginSearchMatch(login: ExtensionLogin, query: string): boolean {
  return extensionLoginSearchMatch(login, query)
}
