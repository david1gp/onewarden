import type { ExtensionLogin } from "../ExtensionLogin.js"

export function extensionFullWindowLoginUriMatch(login: ExtensionLogin, hostname: string | null): boolean {
  if (!hostname) return true
  if (!login.uri) return false
  const needle = hostname.toLowerCase()
  const loginHostname = hostnameParse(login.uri)
  if (!loginHostname) return false
  if (loginHostname === needle) return true
  return loginHostname.endsWith(`.${needle}`)
}

function hostnameParse(uri: string): string | null {
  try {
    return new URL(uri).hostname.toLowerCase()
  } catch {
    return null
  }
}
