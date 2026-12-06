import { defineConfig } from "vitest/config";
import noMediapipeTelemetry from "./scripts/vite-no-mediapipe-telemetry";

export default defineConfig({
  plugins: [noMediapipeTelemetry()],
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    // inline tasks-vision (if a test ever imports it) so the plugin's transform applies
    server: { deps: { inline: [/@mediapipe\/tasks-vision/] } },
  },
});
