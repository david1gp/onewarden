import solid from "@solidjs/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { solidAiSrcPlugin } from "ai-src/solid"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [tailwindcss(), solidAiSrcPlugin(), solid()],
  build: {
    outDir: "dist/client",
    assetsDir: "assets",
    emptyOutDir: true,
  },
})
