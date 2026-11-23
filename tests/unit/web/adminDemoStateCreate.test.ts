import { expect, test } from "bun:test"
import { createRoot, flush } from "solid-js"
import { adminSettingsViewStateCreate } from "../../../src/web/admin/adminSettingsViewStateCreate.js"
import { adminShellStateCreate } from "../../../src/web/admin/adminShellStateCreate.js"
import { adminDemoStateCreate } from "../../../src/web/demo/adminDemoStateCreate.js"
import { adminSettingsDemoData } from "../../../src/web/demo/adminSettingsDemoData.js"

test("admin demo state filters users and switches search scope with sections", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()

    return () => {
      flush()
      try {
        state.selectSection("users")
        flush()
        state.setSearchQuery("disabled")
        flush()

        expect(state.search()).toEqual({ query: "disabled", scope: "users" })
        expect(state.filteredUsers().map((user) => user.name)).toEqual(["Jamie Patel"])

        state.selectSection("organizations")
        flush()

        expect(state.search()).toEqual({ query: "", scope: "organizations" })
        expect(state.filteredOrganizations().map((organization) => organization.name)).toEqual([
          "Acme Core Infrastructure",
          "Acme Design Studio",
          "Legacy Labs",
        ])
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo state tracks setting overrides and feedback lifecycle", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()

    return () => {
      flush()
      try {
        expect(state.settings().signupsAllowed).toBe(true)
        expect(state.settings().overrides).not.toContain("signupsAllowed")

        state.toggleSetting("signupsAllowed")
        flush()

        expect(state.settings().signupsAllowed).toBe(false)
        expect(state.settings().overrides).toContain("signupsAllowed")

        state.showFeedback({ kind: "success", message: "Demo feedback" })
        flush()
        expect(state.feedback()).toEqual({ kind: "success", message: "Demo feedback" })

        state.clearFeedback()
        flush()

        expect(state.feedback()).toBeNull()
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo grouped settings update derived values and disable dependent fields", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()

    return () => {
      flush()
      try {
        expect(state.settingDisabled("ssoClientId")).toBe(true)
        state.toggleSetting("ssoEnabled")
        flush()
        expect(state.settingDisabled("ssoClientId")).toBe(false)

        state.updateTextSetting("domain", "https://vault.demo.internal/team/")
        flush()
        expect(state.settings().readOnly.domainOrigin).toBe("https://vault.demo.internal")
        expect(state.settings().readOnly.domainPath).toBe("/team")
        expect(state.settings().readOnly.ssoCallbackPath).toBe(
          "https://vault.demo.internal/team/identity/connect/oidc-signin",
        )

        state.toggleSetting("mailEnabled")
        flush()
        expect(state.settingDisabled("smtpFrom")).toBe(true)
        expect(state.settingDisabled("emailTokenSize")).toBe(true)
        state.toggleSetting("mailEnabled")
        flush()
        expect(state.settingDisabled("emailTokenSize")).toBe(false)

        state.toggleSetting("useSendmail")
        flush()
        expect(state.settingDisabled("smtpHost")).toBe(true)
        expect(state.settings().readOnly.email2faEnabled).toBe(true)
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo settings supports password visibility, save state, warnings, and guarded submit", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()
    const settingsViewState = adminSettingsViewStateCreate(state)

    return () => {
      flush()
      try {
        expect(state.adminTokenWarning()).toBe(true)
        expect(settingsViewState.passwordType("adminToken")).toBe("password")
        flush()
        settingsViewState.togglePasswordVisibility("adminToken")()
        flush()
        expect(settingsViewState.passwordType("adminToken")).toBe("text")
        flush()

        state.updateTextSetting("adminToken", "$argon2id$v=19$demo")
        flush()
        expect(state.adminTokenWarning()).toBe(false)
        state.updateTextSetting("domain", "https://saved.demo.internal")
        flush()
        expect(state.settingsDirty()).toBe(true)
        state.saveSettings()
        flush()
        expect(state.settingsDirty()).toBe(false)
        expect(state.feedback()).toEqual({ kind: "success", message: "Configuration saved in demo state." })

        let prevented = false
        settingsViewState.preventEnter({
          key: "Enter",
          preventDefault: () => (prevented = true),
        } as unknown as KeyboardEvent)
        expect(prevented).toBe(true)
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo reset confirmation restores defaults before showing success", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()
    const shell = adminShellStateCreate(state)

    return () => {
      flush()
      try {
        state.toggleSetting("signupsAllowed")
        flush()
        state.requestConfirmation({
          action: "resetSettings",
          entityId: null,
          title: "Reset overridden settings?",
          message: "This will restore all demo settings to their server defaults.",
        })
        flush()

        shell.confirm()
        flush()

        expect(state.settings()).toEqual({ ...adminSettingsDemoData, overrides: [] })
        expect(state.confirmation()).toBeNull()
        expect(state.feedback()).toEqual({
          kind: "success",
          message: "Reset overridden settings Demo state confirmed.",
        })
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo confirms user actions and updates user state", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()
    const shell = adminShellStateCreate(state)

    return () => {
      flush()
      try {
        state.selectUser("user-alex-rivera")
        flush()
        state.openDialog({ kind: "userDetails", entityId: "user-alex-rivera" })
        flush()
        shell.remove2fa()
        flush()

        expect(state.confirmation()).toMatchObject({ action: "remove2fa", entityId: "user-alex-rivera" })
        shell.confirm()
        flush()
        expect(state.users().find((user) => user.id === "user-alex-rivera")?.twoFactorEnabled).toBe(false)

        state.userDeauthorizeSessions("user-alex-rivera")
        state.userRemoveSsoAssociation("user-alex-rivera")
        flush()
        const alex = state.users().find((user) => user.id === "user-alex-rivera")
        expect(alex?.sessionsDeauthorizedAt).toEqual(expect.any(String))
        expect(alex?.ssoIdentifier).toBeNull()

        state.userSetStatus("user-jamie-patel", "active")
        state.userResendInvitation("user-taylor-nguyen")
        state.usersReload()
        flush()
        state.clientsForceResync()
        flush()
        expect(state.users().find((user) => user.id === "user-jamie-patel")?.status).toBe("active")
        expect(state.users().find((user) => user.id === "user-taylor-nguyen")?.invitationSentAt).toEqual(
          expect.any(String),
        )
        expect(state.lastUsersReloadedAt()).toEqual(expect.any(String))
        expect(state.lastClientResyncAt()).toEqual(expect.any(String))
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo edits organization membership roles through the role dialog", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()
    const shell = adminShellStateCreate(state)

    return () => {
      flush()
      try {
        state.openUserOrganizationRole("user-alex-rivera", "organization-acme-core")
        flush()

        expect(state.dialog()).toEqual({ kind: "organizationRole", entityId: "organization-acme-core" })
        expect(state.selectedUserOrganization()?.role).toBe("owner")

        state.organizationRole.set("manager")
        flush()
        shell.saveOrganizationRole({ preventDefault: () => undefined } as SubmitEvent)
        flush()

        expect(state.dialog()).toBeNull()
        expect(
          state
            .users()
            .find((user) => user.id === "user-alex-rivera")
            ?.organizations?.find((organization) => organization.id === "organization-acme-core")?.role,
        ).toBe("manager")
        expect(state.feedback()?.message).toBe("Updated alex.rivera@acme.internal's role in Acme Core Infrastructure.")
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo reloads and updates organization administration state", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()
    const shell = adminShellStateCreate(state)

    return () => {
      flush()
      try {
        const organization = state.organizations().find((item) => item.id === "organization-acme-core")
        expect(organization).toMatchObject({
          billingEmail: "billing@acme.internal",
          memberCount: 24,
          cipherCount: 148,
          attachmentCount: 12,
          collectionCount: 9,
          groupCount: 4,
          eventCount: 312,
        })
        expect(organization?.uuid).toMatch(/^[0-9a-f-]{36}$/)

        state.selectOrganization("organization-acme-core")
        flush()
        state.openDialog({ kind: "organizationDetails", entityId: "organization-acme-core" })
        flush()
        shell.toggleOrganizationStatus()
        flush()
        shell.confirm()
        flush()
        expect(state.selectedOrganization()?.status).toBe("disabled")

        state.openDialog({ kind: "organizationDetails", entityId: "organization-acme-core" })
        flush()
        shell.toggleOrganizationStatus()
        flush()
        shell.confirm()
        flush()
        expect(state.selectedOrganization()?.status).toBe("active")

        state.organizationsReload()
        flush()
        expect(state.lastOrganizationsReloadedAt()).toEqual(expect.any(String))
        expect(state.organizations()).toHaveLength(3)
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo requires an exact organization UUID before destructive deletion", () => {
  createRoot((dispose) => {
    const state = adminDemoStateCreate()
    const shell = adminShellStateCreate(state)

    return () => {
      flush()
      try {
        const organization = state.organizations().find((item) => item.id === "organization-acme-design")
        expect(organization).toBeDefined()
        if (!organization) return

        state.selectOrganization(organization.id)
        flush()
        state.openDialog({ kind: "organizationDetails", entityId: organization.id })
        flush()
        shell.deleteOrganization()
        flush()

        expect(state.confirmation()).toMatchObject({
          action: "deleteOrganization",
          entityId: organization.id,
          requiredInput: organization.uuid,
        })
        state.setConfirmationInput(`${organization.uuid} `)
        flush()
        shell.confirm()
        flush()
        expect(state.organizations()).toHaveLength(3)
        expect(state.confirmation()).not.toBeNull()
        expect(state.feedback()).toEqual({ kind: "error", message: "The organization UUID does not match." })

        state.setConfirmationInput(organization.uuid)
        flush()
        shell.confirm()
        flush()
        expect(state.organizations().some((item) => item.id === organization.id)).toBe(false)
        expect(state.selectedOrganization()).toBeNull()
        expect(state.dialog()).toBeNull()
        expect(state.users().find((user) => user.id === "user-alex-rivera")?.organizationCount).toBe(1)
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("admin demo diagnostics generates redacted support information and copies it", async () => {
  let copied = ""
  const root = createRoot((dispose) => {
    const state = adminDemoStateCreate({
      clipboard: {
        writeText: async (value) => {
          copied = value
        },
      },
    })
    return { dispose, state }
  })

  try {
    root.state.updateTextSetting("domain", "https://changed.demo.internal")
    flush()
    root.state.generateSupportInformation()
    flush()
    flush()

    const supportInformation = root.state.supportInformation()
    expect(supportInformation).toEqual(expect.any(String))
    if (supportInformation === null) return
    expect(supportInformation).toContain("* Web-vault latest: v2025.9.0")
    expect(supportInformation).toContain('"domain": "https://changed.demo.internal"')
    expect(supportInformation).toContain('"adminToken": "<redacted>"')

    await root.state.copySupportInformation()

    expect(copied).toBe(supportInformation)
    expect(root.state.feedback()).toEqual({ kind: "success", message: "Support information copied to clipboard." })
  } finally {
    root.dispose()
    flush()
  }
})
