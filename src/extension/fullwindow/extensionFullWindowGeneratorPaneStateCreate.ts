import { createMemo } from "solid-js"
import { createSignalObject, type SignalObject } from "#ui/utils/createSignalObject.js"
import { passphraseGenerate } from "../../shared/crypto/passphraseGenerate.js"
import { passwordGenerate } from "../../shared/crypto/passwordGenerate.js"
import { extensionGeneratorPreferencesDefault } from "../storage/extensionGeneratorPreferencesDefault.js"
import type { ExtensionGeneratorPreferences } from "../storage/extensionGeneratorPreferencesSchema.js"
import { extensionFullWindowGeneratorMode } from "./ExtensionFullWindowGeneratorMode.js"
import { type JSX } from "@solidjs/web"

type PasswordCopyStatus = "idle" | "copying" | "copied" | "error"

const PASSPHRASE_WORDS_MIN = 3
const PASSPHRASE_WORDS_MAX = 20

/** Local controls and secure generation state for the full-window passphrase and password generator. */
export function extensionFullWindowGeneratorPaneStateCreate(
  options: {
    initialMode?: keyof typeof extensionFullWindowGeneratorMode
    initialPreferences?: ExtensionGeneratorPreferences
    initialPassword?: string
    initialPasswordVisible?: boolean
    initialCopyStatus?: PasswordCopyStatus
    initialErrorMessage?: string | null
    passwordGenerate?: typeof passwordGenerate
    passphraseGenerate?: typeof passphraseGenerate
    clipboardWrite?: (value: string) => Promise<void>
    onPreferencesChange?: (preferences: ExtensionGeneratorPreferences) => void
  } = {},
) {
  type Preferences = ExtensionGeneratorPreferences
  type CharacterGroup = keyof Preferences["password"]["characterPolicy"]
  const initialPreferences: Preferences = options.initialPreferences ?? {
    ...extensionGeneratorPreferencesDefault,
    mode: options.initialMode ?? extensionFullWindowGeneratorMode.passphrase,
  }
  const preferences = createSignalObject({
    ...initialPreferences,
    passwordVisible: options.initialPasswordVisible ?? initialPreferences.passwordVisible ?? true,
  })

  const generate = (next: Preferences) =>
    next.mode === extensionFullWindowGeneratorMode.passphrase
      ? (options.passphraseGenerate ?? passphraseGenerate)(next.passphrase)
      : (options.passwordGenerate ?? passwordGenerate)(next.password)

  const initialGeneration = options.initialPassword === undefined ? generate(initialPreferences) : undefined
  const passwordSignal = createSignalObject(
    options.initialPassword ?? (initialGeneration?.success ? initialGeneration.data : ""),
  )
  const copyStatusSignal = createSignalObject<PasswordCopyStatus>(options.initialCopyStatus ?? "idle")
  const errorMessageSignal = createSignalObject<string | null>(
    options.initialErrorMessage ?? (initialGeneration?.success === false ? initialGeneration.errorMessage : null),
  )

  const passphraseMode = () => preferences.get().mode === extensionFullWindowGeneratorMode.passphrase
  const wordCount = () => preferences.get().passphrase.numWords
  const characterGroupEnabled = (group: CharacterGroup) => preferences.get().password.characterPolicy[group]
  const enabledCharacterGroupCount = createMemo(
    () => Object.values(preferences.get().password.characterPolicy).filter(Boolean).length,
  )

  const passwordRegenerate = (next = preferences.get()) => {
    const result = generate(next)
    if (!result.success) {
      errorMessageSignal.set(result.errorMessage)
      return
    }
    passwordSignal.set(result.data)
    copyStatusSignal.set("idle")
    errorMessageSignal.set(null)
  }

  const preferencesUpdate = (next: Preferences, regenerate = true) => {
    preferences.set(next)
    if (regenerate) passwordRegenerate(next)
    options.onPreferencesChange?.(next)
  }

  const modeSignal: SignalObject<string> = {
    get: () => preferences.get().mode,
    set: (mode) => {
      const current = preferences.get()
      if (mode !== extensionFullWindowGeneratorMode.passphrase && mode !== extensionFullWindowGeneratorMode.password)
        return
      if (mode !== current.mode) preferencesUpdate({ ...current, mode })
    },
  }

  const characterGroupSet = (group: CharacterGroup, enabled: boolean) => {
    if (!enabled && characterGroupEnabled(group) && enabledCharacterGroupCount() === 1) return
    const current = preferences.get()
    preferencesUpdate({
      ...current,
      password: {
        ...current.password,
        characterPolicy: { ...current.password.characterPolicy, [group]: enabled },
      },
    })
  }
  const characterGroupDisabled = (group: CharacterGroup) =>
    characterGroupEnabled(group) && enabledCharacterGroupCount() === 1

  const passwordVisibilityToggle = () => {
    const current = preferences.get()
    preferencesUpdate({ ...current, passwordVisible: !current.passwordVisible }, false)
  }
  const passwordLengthSet = (length: number) => {
    if (!Number.isFinite(length)) return
    const current = preferences.get()
    preferencesUpdate({
      ...current,
      password: { ...current.password, length: Math.min(128, Math.max(5, Math.trunc(length))) },
    })
  }
  const passwordLengthInput: JSX.EventHandlerUnion<HTMLInputElement, InputEvent> = (event) =>
    passwordLengthSet(Number(event.currentTarget.value))

  const passphraseUpdate = (update: Partial<Preferences["passphrase"]>) => {
    const current = preferences.get()
    preferencesUpdate({ ...current, passphrase: { ...current.passphrase, ...update } })
  }
  const wordCountSet = (count: number) => {
    if (!Number.isFinite(count)) return
    passphraseUpdate({ numWords: Math.min(PASSPHRASE_WORDS_MAX, Math.max(PASSPHRASE_WORDS_MIN, Math.trunc(count))) })
  }
  const wordCountInput: JSX.EventHandlerUnion<HTMLInputElement, InputEvent> = (event) =>
    wordCountSet(Number(event.currentTarget.value))

  const wordSeparatorSet = (separator: string) => passphraseUpdate({ wordSeparator: [...separator].at(-1) ?? "" })
  const wordSeparatorInput: JSX.EventHandlerUnion<HTMLInputElement, InputEvent> = (event) =>
    wordSeparatorSet(event.currentTarget.value)

  const includeNumberSet = (includeNumber: boolean) => passphraseUpdate({ includeNumber })
  const lengthSignal: SignalObject<number> = { get: () => preferences.get().password.length, set: passwordLengthSet }
  const wordCountSignal: SignalObject<number> = { get: wordCount, set: wordCountSet }

  const passwordCopy = async () => {
    copyStatusSignal.set("copying")
    const clipboardWrite = options.clipboardWrite ?? navigator.clipboard?.writeText.bind(navigator.clipboard)
    if (clipboardWrite === undefined) {
      copyStatusSignal.set("error")
      return
    }
    try {
      await clipboardWrite(passwordSignal.get())
      copyStatusSignal.set("copied")
    } catch {
      copyStatusSignal.set("error")
    }
  }

  return {
    modeSignal,
    modeOptions: () => [extensionFullWindowGeneratorMode.passphrase, extensionFullWindowGeneratorMode.password],
    passphraseMode,
    lengthSignal,
    lowercase: () => characterGroupEnabled("lowercase"),
    uppercase: () => characterGroupEnabled("uppercase"),
    numbers: () => characterGroupEnabled("numbers"),
    symbols: () => characterGroupEnabled("symbols"),
    lowercaseSet: (enabled: boolean) => characterGroupSet("lowercase", enabled),
    uppercaseSet: (enabled: boolean) => characterGroupSet("uppercase", enabled),
    numbersSet: (enabled: boolean) => characterGroupSet("numbers", enabled),
    symbolsSet: (enabled: boolean) => characterGroupSet("symbols", enabled),
    lowercaseDisabled: () => characterGroupDisabled("lowercase"),
    uppercaseDisabled: () => characterGroupDisabled("uppercase"),
    numbersDisabled: () => characterGroupDisabled("numbers"),
    symbolsDisabled: () => characterGroupDisabled("symbols"),
    wordCountSignal,
    wordCount,
    wordCountSet,
    wordCountInput,
    wordSeparator: () => preferences.get().passphrase.wordSeparator,
    wordSeparatorSet,
    wordSeparatorInput,
    includeNumber: () => preferences.get().passphrase.includeNumber,
    includeNumberSet,
    password: passwordSignal.get,
    passwordVisible: () => preferences.get().passwordVisible,
    passwordVisibilityToggle,
    passwordLengthSet,
    passwordLengthInput,
    passwordRegenerate: () => passwordRegenerate(),
    passwordCopy,
    copyStatus: copyStatusSignal.get,
    errorMessage: errorMessageSignal.get,
  }
}
