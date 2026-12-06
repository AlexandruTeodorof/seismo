import { defineConfig } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl";

export default defineConfig(({ mode }) => ({
  plugins: mode === "lan" ? [basicSsl()] : [],
  worker: { format: "es" },
}));
