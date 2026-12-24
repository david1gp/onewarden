import * as v from "valibot"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { BitwardenPasswordTokenResponse } from "../../../shared/api/bitwardenPasswordTokenResponseSchema.js"
import { bitwardenRefreshTokenResponseSchema } from "../../../shared/api/bitwardenRefreshTokenResponseSchema.js"
import { resultCreate } from "../../../shared/result/resultCreate.js"
import { resultErrorCreate } from "../../../shared/result/resultErrorCreate.js"
import type { SessionHandoffConsumeResponse } from "../../../shared/sessionHandoff/sessionHandoffConsumeResponseSchema.js"
import { type TwoFactorChallenge, twoFactorChallengeSchema } from "./twoFactorChallengeSchema.js"
import { webAuthApiClientCreate } from "./webAuthApiClientCreate.js"
import { webAuthMasterKeyDerive } from "./webAuthMasterKeyDerive.js"
import { webAuthMasterPasswordHashDerive } from "./webAuthMasterPasswordHashDerive.js"
import type { WebAuthSession } from "./webAuthSessionSchema.js"
import { webAuthStorageCreate } from "./webAuthStorageCreate.js"
import { webAuthTokenEmailResolve } from "./webAuthTokenEmailResolve.js"
import type { WebAuthTwoFactorDuoActivatePayload } from "./webAuthTwoFactorDuoActivatePayloadSchema.js"
import type { WebAuthTwoFactorWebAuthnActivatePayload } from "./webAuthTwoFactorWebAuthnActivatePayloadSchema.js"
import type { WebAuthTwoFactorYubikeyActivatePayload } from "./webAuthTwoFactorYubikeyActivatePayloadSchema.js"
import { webAuthUserIdResolve } from "./webAuthUserIdResolve.js"
import { webAuthUserKeysGenerate } from "./webAuthUserKeysGenerate.js"
import { webAuthUserKeyUnlock } from "./webAuthUserKeyUnlock.js"

export type WebAuthStatus = "unauthenticated" | "locked" | "unlocked"

export interface WebAuthLoginOptions {
  email: string
  masterPassword: string
  rememberEmail?: boolean
}

export interface WebAuthRegisterOptions {
  email: string
  masterPassword: string
  name?: string | null
  masterPasswordHint?: string | null
  rememberEmail?: boolean
}

export interface WebAuthSsoMasterPasswordSetupOptions {
  email: string
  userId: string
  accessToken: string
  refreshToken: string
  tokenExpiresAt: number
  kdf: number
  kdfIterations: number
  kdfMemory: number | null
  kdfParallelism: number | null
  masterPassword: string
  masterPasswordHint?: string | null
}

export interface WebAuthTwoFactorLoginOptions {
  provider: string | number
  token: string
  remember?: boolean
  email?: string
  masterPassword?: string
}

export interface PendingTwoFactorContext {
  email: string
  masterPassword?: string
  passwordHashB64: string
  kdfMetadata: {
    kdfType: number
    iterations: number
    memory: number | null
    parallelism: number | null
  }
  rememberEmail?: boolean
  challenge: TwoFactorChallenge
}

const WEB_AUTH_TOKEN_REFRESH_THRESHOLD_MS = 5 * 60 * 1_000

export function webAuthSessionCreate(
  options: {
    storage?: ReturnType<typeof webAuthStorageCreate>
    apiClient?: ReturnType<typeof webAuthApiClientCreate>
  } = {},
) {
  const storage = options.storage ?? webAuthStorageCreate()
  const apiClient = options.apiClient ?? webAuthApiClientCreate()

  const loadedSessionResult = storage.sessionLoad()
  const initialSession = loadedSessionResult.success ? loadedSessionResult.data : null
  const rememberedEmailResult = storage.rememberedEmailLoad()
  const initialRememberedEmail = rememberedEmailResult.success ? rememberedEmailResult.data : null

  const session = createSignalObject<WebAuthSession | null>(initialSession)
  const status = createSignalObject<WebAuthStatus>(initialSession !== null ? "locked" : "unauthenticated")
  const rememberedEmail = createSignalObject<string | null>(initialRememberedEmail)
  const pendingTwoFactor = createSignalObject<PendingTwoFactorContext | null>(null)

  let inMemoryUserKey: Uint8Array | null = null
  let refreshInFlight: {
    session: WebAuthSession
    refreshToken: string
    promise: Promise<Result<WebAuthSession | null>>
  } | null = null

  const clearUserKey = (): void => {
    inMemoryUserKey?.fill(0)
    inMemoryUserKey = null
  }

  const isUnlocked = (): boolean => status.get() === "unlocked" && inMemoryUserKey !== null
  const isLocked = (): boolean => status.get() === "locked"
  const isUnauthenticated = (): boolean => status.get() === "unauthenticated"

  const lock = (): Result<void> => {
    clearUserKey()
    if (session.get() !== null) {
      status.set("locked")
    } else {
      status.set("unauthenticated")
    }
    return resultCreate(undefined)
  }

  const logout = (): Result<void> => {
    clearUserKey()
    session.set(null)
    pendingTwoFactor.set(null)
    status.set("unauthenticated")
    storage.sessionClear()
    return resultCreate(undefined)
  }

  const sessionIdentityMatches = (candidate: WebAuthSession | null, expected: WebAuthSession): boolean =>
    candidate !== null && candidate === expected && candidate.refreshToken === expected.refreshToken

  const refreshCredentialsRejected = (result: ResultErr): boolean => {
    if (result.code === "platform.unauthorized" || result.statusCode === 401) return true
    if (result.statusCode !== 400 || result.errorData === undefined || result.errorData === null) return false
    const parsed = v.safeParse(v.pipe(v.string(), v.parseJson()), result.errorData)
    if (!parsed.success || typeof parsed.output !== "object" || parsed.output === null) return false
    return "error" in parsed.output && parsed.output.error === "invalid_grant"
  }

  const sessionInvalidateIfCurrent = (expectedSession: WebAuthSession): Result<boolean> => {
    if (!sessionIdentityMatches(session.get(), expectedSession)) return resultCreate(false)
    const storedSessionResult = storage.sessionLoad()
    if (!storedSessionResult.success) return storedSessionResult
    if (storedSessionResult.data !== null && storedSessionResult.data.refreshToken !== expectedSession.refreshToken) {
      return resultCreate(false)
    }
    const clearResult = storage.sessionClear()
    if (!clearResult.success) return clearResult
    clearUserKey()
    session.set(null)
    pendingTwoFactor.set(null)
    status.set("unauthenticated")
    return resultCreate(true)
  }

  const sessionRefresh = async (currentSession: WebAuthSession): Promise<Result<WebAuthSession | null>> => {
    const op = "webAuthSession.restore"
    const refreshResult = await apiClient.refreshToken({
      grant_type: "refresh_token",
      refresh_token: currentSession.refreshToken,
      client_id: "web",
    })
    if (!refreshResult.success) {
      if (!sessionIdentityMatches(session.get(), currentSession)) return resultCreate(session.get())
      if (!refreshCredentialsRejected(refreshResult)) return refreshResult
      const invalidateResult = sessionInvalidateIfCurrent(currentSession)
      if (!invalidateResult.success) return invalidateResult
      if (!invalidateResult.data) return resultCreate(session.get())
      return refreshResult
    }

    const responseValidation = v.safeParse(bitwardenRefreshTokenResponseSchema, refreshResult.data)
    if (!responseValidation.success) {
      return resultErrorCreate(op, "Token refresh response is invalid.", {
        code: "platform.internal",
        statusCode: 500,
        errorData: v.summarize(responseValidation.issues),
      })
    }
    const expiresAt = Date.now() + responseValidation.output.expires_in * 1_000
    if (!Number.isSafeInteger(expiresAt) || expiresAt < 0) {
      return resultErrorCreate(op, "Token expiration is invalid.", {
        code: "platform.internal",
        statusCode: 500,
      })
    }
    const refreshedSession: WebAuthSession = {
      ...currentSession,
      accessToken: responseValidation.output.access_token,
      refreshToken: responseValidation.output.refresh_token,
      expiresAt,
    }
    if (!sessionIdentityMatches(session.get(), currentSession)) return resultCreate(session.get())
    const storedSessionResult = storage.sessionLoad()
    if (!storedSessionResult.success) return storedSessionResult
    // eslint-disable-next-line @typescript-eslint/prefer-optional-chain -- not a bug: `?.` would be equivalent; security-path null check kept as written
    if (storedSessionResult.data === null || storedSessionResult.data.refreshToken !== currentSession.refreshToken) {
      return resultCreate(session.get())
    }
    const saveResult = storage.sessionSave(refreshedSession)
    if (!saveResult.success) {
      return resultErrorCreate(op, "Failed to persist refreshed session.", {
        code: "platform.internal",
        statusCode: 500,
      })
    }
    session.set(refreshedSession)
    return resultCreate(refreshedSession)
  }

  const refreshCoordinated = (currentSession: WebAuthSession): Promise<Result<WebAuthSession | null>> => {
    if (
      refreshInFlight !== null &&
      refreshInFlight.session === currentSession &&
      refreshInFlight.refreshToken === currentSession.refreshToken
    ) {
      return refreshInFlight.promise
    }
    const refreshPromise = sessionRefresh(currentSession)
    const inFlight = { session: currentSession, refreshToken: currentSession.refreshToken, promise: refreshPromise }
    refreshInFlight = inFlight
    void refreshPromise.then(
      () => {
        if (refreshInFlight === inFlight) refreshInFlight = null
      },
      () => {
        if (refreshInFlight === inFlight) refreshInFlight = null
      },
    )
    return refreshPromise
  }

  const restore = async (): Promise<Result<WebAuthSession | null>> => {
    const currentSession = session.get()
    if (currentSession === null) return resultCreate(null)
    if (currentSession.expiresAt > Date.now() + WEB_AUTH_TOKEN_REFRESH_THRESHOLD_MS) {
      return resultCreate(currentSession)
    }
    return refreshCoordinated(currentSession)
  }

  const sessionHandoffAccept = (
    response: SessionHandoffConsumeResponse,
    transferredUserKey: Uint8Array,
  ): Result<WebAuthSession> => {
    const op = "webAuthSession.sessionHandoffAccept"
    if (transferredUserKey.byteLength !== 64) {
      return resultErrorCreate(op, "Transferred user key is invalid.", {
        code: "platform.invalid-request",
        statusCode: 400,
      })
    }
    const newSession: WebAuthSession = {
      email: response.email,
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
      tokenType: "Bearer",
      expiresAt: Date.now() + response.expiresIn * 1_000,
      userId: response.userId,
      kdf: response.kdf,
      kdfIterations: response.kdfIterations,
      kdfMemory: response.kdfMemory,
      kdfParallelism: response.kdfParallelism,
      encryptedUserKey: response.encryptedUserKey,
    }
    const saveResult = storage.sessionSave(newSession)
    if (!saveResult.success) return saveResult
    clearUserKey()
    inMemoryUserKey = transferredUserKey
    session.set(newSession)
    pendingTwoFactor.set(null)
    status.set("unlocked")
    return resultCreate(newSession)
  }

  const ssoSessionAccept = (token: BitwardenPasswordTokenResponse): Result<WebAuthSession> => {
    const op = "webAuthSession.ssoSessionAccept"
    const email = webAuthTokenEmailResolve(token.access_token)
    if (email === null) {
      return resultErrorCreate(op, "Access token is missing a valid email claim.", {
        code: "platform.invalid-request",
        statusCode: 400,
      })
    }

    if (!token.UserDecryptionOptions.HasMasterPassword) {
      return resultErrorCreate(
        op,
        "First-login setup is required for this SSO account. Please set up your master password on your initial login.",
        {
          code: "auth.master-password-setup-required",
          statusCode: 400,
        },
      )
    }

    const encryptedUserKey =
      token.UserDecryptionOptions.MasterPasswordUnlock?.MasterKeyEncryptedUserKey ?? token.Key ?? ""
    if (encryptedUserKey.length === 0) {
      return resultErrorCreate(op, "Token response did not provide an encrypted user key.", {
        code: "platform.internal",
        statusCode: 500,
      })
    }

    const newSession: WebAuthSession = {
      email,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      tokenType: "Bearer",
      expiresAt: Date.now() + token.expires_in * 1_000,
      userId: webAuthUserIdResolve(token.access_token),
      kdf: token.Kdf,
      kdfIterations: token.KdfIterations,
      kdfMemory: token.KdfMemory,
      kdfParallelism: token.KdfParallelism,
      encryptedUserKey,
    }

    const saveResult = storage.sessionSave(newSession)
    if (!saveResult.success) return saveResult

    clearUserKey()
    session.set(newSession)
    pendingTwoFactor.set(null)
    status.set("locked")
    return resultCreate(newSession)
  }

  const unlock = async (masterPassword: string): Promise<Result<void>> => {
    const op = "webAuthSession.unlock"
    const currentSession = session.get()
    if (currentSession === null) {
      return resultErrorCreate(op, "No active vault session to unlock.", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    }

    const unlockResult = await webAuthUserKeyUnlock(
      masterPassword,
      currentSession.email,
      {
        kdfType: currentSession.kdf,
        iterations: currentSession.kdfIterations,
        memory: currentSession.kdfMemory,
        parallelism: currentSession.kdfParallelism,
      },
      currentSession.encryptedUserKey,
    )
    if (!unlockResult.success) {
      return resultErrorCreate(op, "Invalid master password.")
    }

    clearUserKey()
    inMemoryUserKey = unlockResult.data
    status.set("unlocked")
    return resultCreate(undefined)
  }

  const masterPasswordHashDeriveForSession = async (
    password: string,
    emailOverride?: string,
    kdfOverride?: { kdfType: number; iterations: number; memory: number | null; parallelism: number | null },
  ): Promise<Result<string>> => {
    const currentSession = session.get()
    const targetEmail = emailOverride ?? currentSession?.email
    if (!targetEmail) {
      return resultErrorCreate("webAuthSession.masterPasswordHash", "No email available to derive password hash.")
    }
    const kdf = kdfOverride ?? {
      kdfType: currentSession?.kdf ?? 0,
      iterations: currentSession?.kdfIterations ?? 600_000,
      memory: currentSession?.kdfMemory ?? null,
      parallelism: currentSession?.kdfParallelism ?? null,
    }
    const masterKeyResult = await webAuthMasterKeyDerive(password, targetEmail, kdf)
    if (!masterKeyResult.success) return masterKeyResult
    const masterKey = masterKeyResult.data
    const hashResult = await webAuthMasterPasswordHashDerive(password, masterKey)
    masterKey.fill(0)
    return hashResult
  }

  const login = async (loginOptions: WebAuthLoginOptions): Promise<Result<WebAuthSession>> => {
    const op = "webAuthSession.login"
    const email = loginOptions.email.trim().toLowerCase()
    const password = loginOptions.masterPassword

    const preloginResult = await apiClient.prelogin(email)
    if (!preloginResult.success) return preloginResult
    const prelogin = preloginResult.data

    const kdfMetadata = {
      kdfType: prelogin.kdfSettings.kdfType,
      iterations: prelogin.kdfSettings.iterations,
      memory: prelogin.kdfSettings.memory,
      parallelism: prelogin.kdfSettings.parallelism,
    }

    const masterKeyResult = await webAuthMasterKeyDerive(password, email, kdfMetadata)
    if (!masterKeyResult.success) return masterKeyResult
    const masterKey = masterKeyResult.data

    const hashResult = await webAuthMasterPasswordHashDerive(password, masterKey)
    masterKey.fill(0)
    if (!hashResult.success) return hashResult
    const passwordHashB64 = hashResult.data

    const deviceIdentifier = storage.deviceIdentifierGet()
    const rememberTokenResult = storage.rememberTokenLoad(email)
    const remembered2faToken = rememberTokenResult.success ? rememberTokenResult.data : null

    // If a remembered device token exists, try logging in with provider 5 (remembered device)
    if (remembered2faToken !== null) {
      const rememberedTokenResult = await apiClient.login({
        username: email,
        passwordHashB64,
        deviceIdentifier,
        twoFactorProvider: 5,
        twoFactorToken: remembered2faToken,
      })
      if (rememberedTokenResult.success) {
        const token = rememberedTokenResult.data
        const encryptedUserKey =
          token.UserDecryptionOptions.MasterPasswordUnlock?.MasterKeyEncryptedUserKey ?? token.Key ?? ""
        if (encryptedUserKey.length > 0) {
          const userKeyResult = await webAuthUserKeyUnlock(password, email, kdfMetadata, encryptedUserKey)
          if (userKeyResult.success) {
            const newSession: WebAuthSession = {
              email,
              accessToken: token.access_token,
              refreshToken: token.refresh_token,
              tokenType: "Bearer",
              expiresAt: Date.now() + token.expires_in * 1000,
              userId: webAuthUserIdResolve(token.access_token),
              kdf: token.Kdf,
              kdfIterations: token.KdfIterations,
              kdfMemory: token.KdfMemory,
              kdfParallelism: token.KdfParallelism,
              encryptedUserKey,
            }
            const saveResult = storage.sessionSave(newSession)
            if (!saveResult.success) return saveResult
            if (loginOptions.rememberEmail) {
              storage.rememberedEmailSave(email)
              rememberedEmail.set(email)
            } else {
              storage.rememberedEmailSave(null)
              rememberedEmail.set(null)
            }
            if (token.TwoFactorToken) {
              storage.rememberTokenSave(email, token.TwoFactorToken)
            }
            clearUserKey()
            inMemoryUserKey = userKeyResult.data
            session.set(newSession)
            pendingTwoFactor.set(null)
            status.set("unlocked")
            return resultCreate(newSession)
          }
        }
      } else {
        storage.rememberTokenClear(email)
      }
    }

    const tokenResult = await apiClient.login({
      username: email,
      passwordHashB64,
      deviceIdentifier,
    })

    if (!tokenResult.success) {
      if (tokenResult.code === "auth.two-factor-required" && tokenResult.errorData) {
        try {
          const challengeResult = v.safeParse(twoFactorChallengeSchema, JSON.parse(tokenResult.errorData))
          if (!challengeResult.success) return tokenResult
          pendingTwoFactor.set({
            email,
            masterPassword: password,
            passwordHashB64,
            kdfMetadata,
            rememberEmail: loginOptions.rememberEmail,
            challenge: challengeResult.output,
          })
        } catch {
          // Ignore invalid challenge data and preserve the original login error.
        }
      }
      return tokenResult
    }
    const token = tokenResult.data

    const encryptedUserKey =
      token.UserDecryptionOptions.MasterPasswordUnlock?.MasterKeyEncryptedUserKey ?? token.Key ?? ""
    if (encryptedUserKey.length === 0) {
      return resultErrorCreate(op, "Token response did not provide an encrypted user key.", {
        code: "platform.internal",
        statusCode: 500,
      })
    }

    const userKeyResult = await webAuthUserKeyUnlock(password, email, kdfMetadata, encryptedUserKey)
    if (!userKeyResult.success) return userKeyResult

    const newSession: WebAuthSession = {
      email,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      tokenType: "Bearer",
      expiresAt: Date.now() + token.expires_in * 1000,
      userId: webAuthUserIdResolve(token.access_token),
      kdf: token.Kdf,
      kdfIterations: token.KdfIterations,
      kdfMemory: token.KdfMemory,
      kdfParallelism: token.KdfParallelism,
      encryptedUserKey,
    }

    const saveResult = storage.sessionSave(newSession)
    if (!saveResult.success) return saveResult
    if (loginOptions.rememberEmail) {
      storage.rememberedEmailSave(email)
      rememberedEmail.set(email)
    } else {
      storage.rememberedEmailSave(null)
      rememberedEmail.set(null)
    }

    clearUserKey()
    inMemoryUserKey = userKeyResult.data
    session.set(newSession)
    pendingTwoFactor.set(null)
    status.set("unlocked")
    return resultCreate(newSession)
  }

  const loginTwoFactor = async (twoFactorOptions: WebAuthTwoFactorLoginOptions): Promise<Result<WebAuthSession>> => {
    const op = "webAuthSession.loginTwoFactor"
    const pending = pendingTwoFactor.get()
    const email = (twoFactorOptions.email ?? pending?.email ?? "").trim().toLowerCase()
    const password = twoFactorOptions.masterPassword ?? pending?.masterPassword
    let passwordHashB64 = pending?.passwordHashB64
    let kdfMetadata = pending?.kdfMetadata

    if ((!passwordHashB64 || !kdfMetadata) && password && email) {
      const preloginResult = await apiClient.prelogin(email)
      if (!preloginResult.success) return preloginResult
      kdfMetadata = {
        kdfType: preloginResult.data.kdfSettings.kdfType,
        iterations: preloginResult.data.kdfSettings.iterations,
        memory: preloginResult.data.kdfSettings.memory,
        parallelism: preloginResult.data.kdfSettings.parallelism,
      }
      const hashResult = await masterPasswordHashDeriveForSession(password, email, kdfMetadata)
      if (!hashResult.success) return hashResult
      passwordHashB64 = hashResult.data
    }

    if (!passwordHashB64 || !kdfMetadata || !password) {
      return resultErrorCreate(op, "Missing authentication credentials for two-factor login.", {
        code: "platform.invalid-request",
        statusCode: 400,
      })
    }

    const deviceIdentifier = storage.deviceIdentifierGet()
    const tokenResult = await apiClient.login({
      username: email,
      passwordHashB64,
      deviceIdentifier,
      twoFactorProvider: twoFactorOptions.provider,
      twoFactorToken: twoFactorOptions.token,
      twoFactorRemember: twoFactorOptions.remember ? "1" : "0",
    })

    if (!tokenResult.success) {
      return tokenResult
    }
    const token = tokenResult.data

    const encryptedUserKey =
      token.UserDecryptionOptions.MasterPasswordUnlock?.MasterKeyEncryptedUserKey ?? token.Key ?? ""
    if (encryptedUserKey.length === 0) {
      return resultErrorCreate(op, "Token response did not provide an encrypted user key.", {
        code: "platform.internal",
        statusCode: 500,
      })
    }

    const userKeyResult = await webAuthUserKeyUnlock(password, email, kdfMetadata, encryptedUserKey)
    if (!userKeyResult.success) return userKeyResult

    const newSession: WebAuthSession = {
      email,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      tokenType: "Bearer",
      expiresAt: Date.now() + token.expires_in * 1000,
      userId: webAuthUserIdResolve(token.access_token),
      kdf: token.Kdf,
      kdfIterations: token.KdfIterations,
      kdfMemory: token.KdfMemory,
      kdfParallelism: token.KdfParallelism,
      encryptedUserKey,
    }

    const saveResult = storage.sessionSave(newSession)
    if (!saveResult.success) return saveResult
    if (twoFactorOptions.remember && token.TwoFactorToken) {
      storage.rememberTokenSave(email, token.TwoFactorToken)
    }
    if (pending?.rememberEmail) {
      storage.rememberedEmailSave(email)
      rememberedEmail.set(email)
    }

    clearUserKey()
    inMemoryUserKey = userKeyResult.data
    session.set(newSession)
    pendingTwoFactor.set(null)
    status.set("unlocked")
    return resultCreate(newSession)
  }

  const register = async (registerOptions: WebAuthRegisterOptions): Promise<Result<void>> => {
    const email = registerOptions.email.trim().toLowerCase()
    const password = registerOptions.masterPassword
    const kdfMetadata = {
      kdfType: 0,
      iterations: 600_000,
      memory: null,
      parallelism: null,
    }

    const keysResult = await webAuthUserKeysGenerate(password, email, kdfMetadata)
    if (!keysResult.success) return keysResult

    const masterKeyResult = await webAuthMasterKeyDerive(password, email, kdfMetadata)
    if (!masterKeyResult.success) return masterKeyResult
    const masterKey = masterKeyResult.data

    const hashResult = await webAuthMasterPasswordHashDerive(password, masterKey)
    masterKey.fill(0)
    if (!hashResult.success) return hashResult

    const registerResult = await apiClient.register({
      email,
      masterPasswordHash: hashResult.data,
      userSymmetricKey: keysResult.data.wrappedUserKey,
      masterPasswordHint: registerOptions.masterPasswordHint,
      name: registerOptions.name,
      kdf: 0,
      kdfIterations: 600_000,
      keys: {
        encryptedPrivateKey: keysResult.data.encryptedPrivateKey,
        publicKey: keysResult.data.publicKey,
      },
    })
    if (!registerResult.success) return registerResult

    if (registerOptions.rememberEmail) {
      storage.rememberedEmailSave(email)
      rememberedEmail.set(email)
    }

    return resultCreate(undefined)
  }

  /**
   * Completes the SSO first-login master-password setup.
   *
   * Generates the user keys exactly as registration does, submits them to `/api/accounts/set-password`
   * with the pending SSO access token, and on success persists a standard session while keeping the
   * decrypted user key in memory only.
   */
  const ssoMasterPasswordSetup = async (
    setupOptions: WebAuthSsoMasterPasswordSetupOptions,
  ): Promise<Result<WebAuthSession>> => {
    const op = "webAuthSession.ssoMasterPasswordSetup"
    const email = setupOptions.email.trim().toLowerCase()
    const password = setupOptions.masterPassword
    const kdfMetadata = {
      kdfType: setupOptions.kdf,
      iterations: setupOptions.kdfIterations,
      memory: setupOptions.kdfMemory,
      parallelism: setupOptions.kdfParallelism,
    }

    const keysResult = await webAuthUserKeysGenerate(password, email, kdfMetadata)
    if (!keysResult.success) return keysResult
    const generated = keysResult.data

    const masterKeyResult = await webAuthMasterKeyDerive(password, email, kdfMetadata)
    if (!masterKeyResult.success) {
      generated.userKey.fill(0)
      return masterKeyResult
    }
    const masterKey = masterKeyResult.data

    const hashResult = await webAuthMasterPasswordHashDerive(password, masterKey)
    masterKey.fill(0)
    if (!hashResult.success) {
      generated.userKey.fill(0)
      return hashResult
    }

    const setPasswordResult = await apiClient.setPassword({
      accessToken: setupOptions.accessToken,
      masterPasswordHash: hashResult.data,
      userSymmetricKey: generated.wrappedUserKey,
      masterPasswordHint: setupOptions.masterPasswordHint ?? null,
      kdf: setupOptions.kdf,
      kdfIterations: setupOptions.kdfIterations,
      kdfMemory: setupOptions.kdfMemory,
      kdfParallelism: setupOptions.kdfParallelism,
      keys: {
        encryptedPrivateKey: generated.encryptedPrivateKey,
        publicKey: generated.publicKey,
      },
    })
    if (!setPasswordResult.success) {
      generated.userKey.fill(0)
      return setPasswordResult
    }

    const newSession: WebAuthSession = {
      email,
      accessToken: setupOptions.accessToken,
      refreshToken: setupOptions.refreshToken,
      tokenType: "Bearer",
      expiresAt: setupOptions.tokenExpiresAt,
      userId: setupOptions.userId,
      kdf: setupOptions.kdf,
      kdfIterations: setupOptions.kdfIterations,
      kdfMemory: setupOptions.kdfMemory,
      kdfParallelism: setupOptions.kdfParallelism,
      encryptedUserKey: generated.wrappedUserKey,
    }

    const saveResult = storage.sessionSave(newSession)
    if (!saveResult.success) {
      generated.userKey.fill(0)
      return resultErrorCreate(op, "Failed to persist the vault session after master password setup.", {
        code: "platform.internal",
        statusCode: 500,
      })
    }

    clearUserKey()
    inMemoryUserKey = generated.userKey
    session.set(newSession)
    pendingTwoFactor.set(null)
    status.set("unlocked")
    return resultCreate(newSession)
  }

  // --- Authenticated Two-Factor Setup Helpers ---

  const currentAccessToken = (): string | null => session.get()?.accessToken ?? null

  const providersTwoFactorGet = async () => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    return apiClient.twoFactorProvidersGet(token)
  }

  const recoverTwoFactorGet = async (password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorRecoverGet(token, hash)
  }

  const providerTwoFactorDisable = async (type: number | string, password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorDisable(token, { type, masterPasswordHash: hash })
  }

  const authenticatorTwoFactorGet = async (password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorAuthenticatorGet(token, hash)
  }

  const authenticatorTwoFactorActivate = async (key: string, totpToken: string | number, password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorAuthenticatorActivate(token, { key, token: totpToken, masterPasswordHash: hash })
  }

  const authenticatorTwoFactorDisable = async (key: string, password: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    const hashResult = await masterPasswordHashDeriveForSession(password)
    if (!hashResult.success) return hashResult
    return apiClient.twoFactorAuthenticatorDisable(token, { key, masterPasswordHash: hashResult.data, type: 0 })
  }

  const emailTwoFactorLoginSend = async (emailOverride?: string, password?: string) => {
    const email = emailOverride ?? pendingTwoFactor.get()?.email ?? session.get()?.email
    const deviceIdentifier = storage.deviceIdentifierGet()
    let hash: string | undefined
    if (password && email) {
      const hashResult = await masterPasswordHashDeriveForSession(password, email)
      if (hashResult.success) hash = hashResult.data
    }
    return apiClient.twoFactorEmailLoginSend({ email, deviceIdentifier, masterPasswordHash: hash })
  }

  const emailTwoFactorGet = async (password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorEmailGet(token, hash)
  }

  const emailTwoFactorSend = async (email: string, password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorEmailSend(token, { email, masterPasswordHash: hash })
  }

  const emailTwoFactorActivate = async (email: string, emailToken: string, password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorEmailActivate(token, { email, token: emailToken, masterPasswordHash: hash })
  }

  const duoTwoFactorGet = async (password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorDuoGet(token, hash)
  }

  const duoTwoFactorActivate = async (payload: WebAuthTwoFactorDuoActivatePayload, password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorDuoActivate(token, { ...payload, masterPasswordHash: hash })
  }

  const yubikeyTwoFactorGet = async (password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorYubikeyGet(token, hash)
  }

  const yubikeyTwoFactorActivate = async (payload: WebAuthTwoFactorYubikeyActivatePayload, password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorYubikeyActivate(token, { ...payload, masterPasswordHash: hash })
  }

  const webauthnTwoFactorGet = async (password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorWebAuthnGet(token, hash)
  }

  const webauthnTwoFactorChallengeGet = async (password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorWebAuthnChallengeGet(token, hash)
  }

  const webauthnTwoFactorActivate = async (payload: WebAuthTwoFactorWebAuthnActivatePayload, password?: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    let hash: string | undefined
    if (password) {
      const hashResult = await masterPasswordHashDeriveForSession(password)
      if (!hashResult.success) return hashResult
      hash = hashResult.data
    }
    return apiClient.twoFactorWebAuthnActivate(token, { ...payload, masterPasswordHash: hash })
  }

  const webauthnTwoFactorDelete = async (id: number | string, password: string) => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    const hashResult = await masterPasswordHashDeriveForSession(password)
    if (!hashResult.success) return hashResult
    return apiClient.twoFactorWebAuthnDelete(token, { id, masterPasswordHash: hashResult.data })
  }

  const deviceVerificationSettingsGet = async () => {
    const token = currentAccessToken()
    if (!token)
      return resultErrorCreate("webAuthSession.twoFactor", "Unauthorized", {
        code: "platform.unauthorized",
        statusCode: 401,
      })
    return apiClient.twoFactorDeviceVerificationSettingsGet(token)
  }

  const rememberedDevicesClear = () => {
    const email = session.get()?.email ?? rememberedEmail.get()
    if (email) {
      storage.rememberTokenClear(email)
    }
    return resultCreate(undefined)
  }

  return {
    status: status.get,
    session: session.get,
    rememberedEmail: rememberedEmail.get,
    pendingTwoFactor: pendingTwoFactor.get,
    pendingTwoFactorSet: pendingTwoFactor.set,
    isUnlocked,
    isLocked,
    isUnauthenticated,
    lock,
    logout,
    restore,
    sessionHandoffAccept,
    ssoSessionAccept,
    ssoMasterPasswordSetup,
    unlock,
    login,
    loginTwoFactor,
    register,
    getUserKey: () => inMemoryUserKey,
    masterPasswordHashDeriveForSession,
    providersTwoFactorGet,
    recoverTwoFactorGet,
    providerTwoFactorDisable,
    authenticatorTwoFactorGet,
    authenticatorTwoFactorActivate,
    authenticatorTwoFactorDisable,
    emailTwoFactorLoginSend,
    emailTwoFactorGet,
    emailTwoFactorSend,
    emailTwoFactorActivate,
    duoTwoFactorGet,
    duoTwoFactorActivate,
    yubikeyTwoFactorGet,
    yubikeyTwoFactorActivate,
    webauthnTwoFactorGet,
    webauthnTwoFactorChallengeGet,
    webauthnTwoFactorActivate,
    webauthnTwoFactorDelete,
    deviceVerificationSettingsGet,
    rememberedDevicesClear,
  }
}
