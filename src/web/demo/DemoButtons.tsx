import { mdiArrowLeft } from "@adaptive-ds/mdi/mdiArrowLeft.js"
import { mdiFolderOutline } from "@adaptive-ds/mdi/mdiFolderOutline.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { For, Show } from "solid-js"
import { Button } from "#ui/interactive/button/Button.jsx"
import { ButtonIcon } from "#ui/interactive/button/ButtonIcon.jsx"
import { ButtonIconOnly } from "#ui/interactive/button/ButtonIconOnly.jsx"
import { buttonVariant } from "#ui/interactive/button/buttonCva.js"
import { CorvuDialog } from "#ui/interactive/dialog/CorvuDialog.jsx"
import { LinkButtonExternal } from "#ui/interactive/link/LinkButton.jsx"
import { LinkButtonIconOnlyExternal } from "#ui/interactive/link/LinkButtonIconOnly.jsx"
import { CorvuPopover } from "#ui/interactive/popover/CorvuPopover.jsx"
import { CopyActionButton } from "../../ui/interactive/button/CopyActionButton.jsx"
import { pageRouteDemo } from "./demo_url/pageRouteDemo.js"
import { demoButtonsStateCreate } from "./demoButtonsStateCreate.js"

export function DemoButtons() {
  const state = demoButtonsStateCreate()

  return (
    <main class="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div class="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <header>
          <LinkButtonExternal href={pageRouteDemo.directory} variant="link" icon={mdiArrowLeft}>
            Demo directory
          </LinkButtonExternal>
          <h1 class="mt-3 font-bold text-3xl tracking-tight">Buttons</h1>
          <p class="mt-1 text-slate-600 dark:text-slate-400">
            Shared button variants, links, and interactive triggers.
          </p>
        </header>

        <section aria-labelledby="button-variants">
          <h2 id="button-variants" class="mb-3 font-semibold text-lg">
            Variants
          </h2>
          <div class="flex flex-wrap items-center gap-3">
            <For each={Object.values(buttonVariant)}>{(variant) => <Button variant={variant}>{variant}</Button>}</For>
          </div>
        </section>

        <section aria-labelledby="button-actions">
          <h2 id="button-actions" class="mb-3 font-semibold text-lg">
            Icons, links, and triggers
          </h2>
          <div class="flex flex-wrap items-center gap-3">
            <ButtonIcon variant="filledBlue" icon={mdiPlus}>
              New item
            </ButtonIcon>
            <ButtonIconOnly variant="outline" icon={mdiPlus} title="Add item" aria-label="Add item" />
            <CopyActionButton
              label="Copy sample"
              copiedLabel="Copied!"
              isCopied={state.isCopied("labeled")}
              onCopy={() => state.sampleCopy("labeled")}
            />
            <LinkButtonExternal href={pageRouteDemo.allItems} variant="outline">
              Open demo vault
            </LinkButtonExternal>
            <LinkButtonIconOnlyExternal
              href={pageRouteDemo.directory}
              variant="outline"
              icon={mdiArrowLeft}
              aria-label="Back to demo directory"
            />
            <CorvuDialog variant="outline" title="Example dialog" buttonChildren="Open dialog">
              <p>This dialog uses the shared button trigger.</p>
            </CorvuDialog>
            <CorvuPopover variant="subtle" buttonChildren="Open popover">
              <p class="p-2">This popover uses the shared button trigger.</p>
            </CorvuPopover>
          </div>
        </section>

        <section aria-labelledby="button-compact">
          <h2 id="button-compact" class="mb-3 font-semibold text-lg">
            Compact use cases
          </h2>
          <div class="space-y-4">
            <div>
              <p class="mb-1 text-sm">Toolbar action (formerly small)</p>
              <Button variant="filledBlue">New item</Button>
            </div>
            <div>
              <p class="mb-1 text-sm">Copy action (formerly small)</p>
              <CopyActionButton
                ariaLabel="Copy compact example"
                copiedAriaLabel="Compact example copied"
                isCopied={state.isCopied("compact")}
                onCopy={() => state.sampleCopy("compact")}
              />
            </div>
            <div>
              <p class="mb-1 text-sm">Compact folder chip (explicit padding)</p>
              <ButtonIcon variant="subtle" icon={mdiFolderOutline} class="rounded-full px-2 py-0.5 text-xs">
                Personal
              </ButtonIcon>
            </div>
            <div>
              <p class="mb-1 text-sm">Card link (explicitly no padding on the link)</p>
              <LinkButtonExternal href={pageRouteDemo.directory} variant="none" class="block p-0 text-left">
                <span class="block rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                  Explore all demos
                </span>
              </LinkButtonExternal>
            </div>
          </div>
        </section>
        <Show when={state.copyError()}>
          <p role="status">Could not access the clipboard.</p>
        </Show>
      </div>
    </main>
  )
}
