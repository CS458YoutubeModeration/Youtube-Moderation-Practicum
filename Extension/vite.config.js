// vite.config.js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
    plugins: [react()],
    base: "./",
    build: {
        outDir: "dist",
        rollupOptions: {
            input: {
                sidepanel: resolve(
                    process.cwd(),
                    "src/sidepanel/index.html"
                ),
                background: resolve(
                    process.cwd(),
                    "src/background/service-worker.js"
                )
            },
            output: {
                entryFileNames: "[name].js"
            }
        }
    }
});