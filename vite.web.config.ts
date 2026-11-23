import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"
import solid from "@solidjs/vite-plugin"

export default defineConfig({
  root: "src/web",
  plugins: [solid(), tailwindcss()],
  build: {
    outDir: "../../build/web",
    emptyOutDir: true,
  },
})
