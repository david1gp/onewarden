import { expect, test } from "bun:test"
import { fireEvent, render } from "@solidjs/testing-library"
import { createRoot, createSignal, flush } from "solid-js"
import { DemoDirectory } from "../../../src/web/demo/DemoDirectory.jsx"
import { pageNameDemo } from "../../../src/web/demo/demo_url/pageNameDemo.js"
import { urlDemo } from "../../../src/web/demo/demo_url/urlDemo.js"
import { demoAdminStateCreate } from "../../../src/web/demo/demoAdminStateCreate.js"
import { demoSettingsStateCreate } from "../../../src/web/demo/demoSettingsStateCreate.js"
import { VaultDemoHeader } from "../../../src/web/demo/VaultDemoHeader.jsx"

test("demo settings follows injected router location and preserves query and hash", async () => {
  const { state, paths, setPathname, dispose } = createRoot((dispose) => {
    const [pathname, setPathname] = createSignal("/demo/settings/profile")
    const paths: string[] = []
    const state = demoSettingsStateCreate({
      pathname,
      search: () => "?from=demo",
      hash: () => "#security",
      navigate: (path) => {
        paths.push(path)
        setPathname(new URL(path, "http://localhost").pathname)
      },
    })
    return { state, paths, setPathname, dispose }
  })
  try {
    flush()
    expect(state.currentSection()).toBe("profile")
    state.sectionSelect("security")
    flush()
    expect(paths).toEqual(["/demo/settings/security?from=demo#security"])
    setPathname("/demo/settings/email")
    flush()
    await Promise.resolve()
    expect(state.currentSection()).toBe("email")
  } finally {
    dispose()
  }
})

test("demo admin uses router push and replace callbacks for login transitions", () => {
  createRoot((dispose) => {
    const [pathname, setPathname] = createSignal(urlDemo(pageNameDemo.admin))
    const pushedPaths: string[] = []
    const replacedPaths: string[] = []
    const state = demoAdminStateCreate({
      pathname,
      search: () => "?from=demo",
      hash: () => "#login",
      navigate: (path) => {
        pushedPaths.push(path)
        setPathname(new URL(path, "http://localhost").pathname)
        flush()
      },
      navigateReplace: (path) => {
        replacedPaths.push(path)
        setPathname(new URL(path, "http://localhost").pathname)
        flush()
      },
    })

    return () => {
      flush()
      try {
        expect(state.loginVisible()).toBe(false)
        flush()
        state.loginShow()
        flush()
        expect(pushedPaths).toEqual(["/demo/admin/login?from=demo#login"])
        expect(state.loginVisible()).toBe(true)
        flush()

        state.loginComplete()
        flush()

        expect(replacedPaths).toEqual(["/demo/admin?from=demo#login"])
        expect(state.loginVisible()).toBe(false)
        flush()
      } finally {
        dispose()
        flush()
      }
    }
  })()
})

test("demo directory and vault header links invoke injected SPA navigation", () => {
  const paths: string[] = []
  const directory = render(() => <DemoDirectory navigate={(path) => paths.push(path)} />)
  const header = render(() => (
    <VaultDemoHeader currentDemo={pageNameDemo.allItems} navigate={(path) => paths.push(path)} />
  ))

  try {
    fireEvent.click(directory.getByRole("link", { name: /Administration Workspace/ }))
    flush()
    fireEvent.click(header.getByRole("link", { name: "Demo Index" }))
    flush()

    expect(paths).toEqual([urlDemo(pageNameDemo.admin), urlDemo(pageNameDemo.directory)])
  } finally {
    directory.unmount()
    header.unmount()
  }
})
