import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Modules the analysis worker (or pure tests) import: no DOM, no node: imports.
const PURE = ["hands", "analyzeSession", "session", "clock", "quality", "cues", "pipeline", "types", "detectClock", "ghost", "follow", "poses", "framing"];
const dir = fileURLToPath(new URL(".", import.meta.url));

describe("capture purity", () => {
  for (const name of PURE) {
    it(`${name}.ts has no node: imports or DOM globals`, () => {
      const text = readFileSync(`${dir}${name}.ts`, "utf8");
      expect(text).not.toMatch(/from\s+["']node:/);
      expect(text).not.toMatch(/(?:import|require)\s*\(?\s*["']node:/);
      expect(text).not.toMatch(/\b(document|window|navigator)\./);
    });
  }
});
