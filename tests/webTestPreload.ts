import { transformAsync } from "@babel/core"
import presetTypescript from "@babel/preset-typescript"
import solid from "@solidjs/babel-plugin"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { plugin } from "bun"
import { readFile } from "node:fs/promises"

const nativeHeaders = globalThis.Headers
const nativeRequest = globalThis.Request
const nativeResponse = globalThis.Response
GlobalRegistrator.register()
globalThis.Headers = nativeHeaders
globalThis.Request = nativeRequest
globalThis.Response = nativeResponse

plugin({
  name: "solid-tsx",
  setup(build) {
    build.onLoad({ filter: /\.tsx$/ }, async (args) => {
      const source = await readFile(args.path, "utf8")
      const transformed = await transformAsync(source, {
        filename: args.path,
        sourceMaps: "inline",
        babelrc: false,
        configFile: false,
        parserOpts: { plugins: ["jsx", "typescript"] },
        plugins: [solid],
        presets: [presetTypescript],
      })
      return { contents: transformed?.code ?? source, loader: "js" }
    })
  },
})
