import type { Result } from "#result"
import { resultCreate } from "../result/resultCreate.js"
import { resultErrorCreate } from "../result/resultErrorCreate.js"
import { bitwardenCipherStringDecrypt } from "./bitwardenCipherStringDecrypt.js"

export async function bitwardenCipherStringDecryptText(
  encryptedString: string,
  userKey: Uint8Array,
): Promise<Result<string>> {
  const op = "bitwardenCipherStringDecryptText"
  const plaintextResult = await bitwardenCipherStringDecrypt(encryptedString, userKey)
  if (!plaintextResult.success) return plaintextResult

  try {
    return resultCreate(new TextDecoder("utf-8", { fatal: true }).decode(plaintextResult.data))
  } catch {
    return resultErrorCreate(op, "Bitwarden cipher string plaintext is not valid UTF-8.", {
      code: "platform.invalid-request",
      statusCode: 400,
    })
  } finally {
    plaintextResult.data.fill(0)
  }
}
