import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

if (process.env.RENDER === "true" && !process.env.VITE_API_URL?.trim()) {
  throw new Error(
    "Set VITE_API_URL on the Render static site to the public backend API URL."
  );
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    watch: {
        ignored: ['**/.vs/**'],
    },
  }
});
