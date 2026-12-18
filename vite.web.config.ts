import solid from "@solidjs/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
  root: "src/web",
  plugins: [solid(), tailwindcss()],
  build: {
    outDir: "../../build/web",
    emptyOutDir: true,
  },
})
