import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl";

// vercel.json is the single source of truth for the response headers;
// `vite preview` serves the same ones so the CSP can be checked locally.
const vercel = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")) as {
  headers: { headers: { key: string; value: string }[] }[];
};
const securityHeaders = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));

export default defineConfig(({ mode }) => ({
  plugins: mode === "lan" ? [basicSsl()] : [],
  worker: { format: "es" },
  preview: { headers: securityHeaders },
}));
