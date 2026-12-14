import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl";
import noMediapipeTelemetry from "./scripts/vite-no-mediapipe-telemetry";

// vercel.json is the single source of truth for the response headers;
// `vite` and `vite preview` serve the same ones so the CSP applies locally too.
const vercel = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")) as {
  headers: { headers: { key: string; value: string }[] }[];
};
const securityHeaders = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));

export default defineConfig(({ mode }) => ({
  plugins: [noMediapipeTelemetry(), ...(mode === "lan" ? [basicSsl()] : [])],
  // Pre-bundling would bypass the plugin's transform in dev; tasks-vision is a single ESM file anyway.
  optimizeDeps: { exclude: ["@mediapipe/tasks-vision"] },
  // stored with each scan
  define: { "import.meta.env.VITE_APP_VERSION": JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev") },
  worker: { format: "es" },
  build: {
    rollupOptions: {
      input: {
        app: fileURLToPath(new URL("./index.html", import.meta.url)),
        lab: fileURLToPath(new URL("./lab.html", import.meta.url)),
        designSystem: fileURLToPath(new URL("./design-system.html", import.meta.url)),
      },
    },
  },
  server: { headers: securityHeaders },
  preview: { headers: securityHeaders },
}));
