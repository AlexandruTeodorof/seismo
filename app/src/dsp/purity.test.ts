import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL(".", import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

describe("dsp purity", () => {
  for (const f of files) {
    it(`${f} has no node: imports or DOM globals`, () => {
      const text = readFileSync(dir + f, "utf8");
      expect(text).not.toMatch(/from\s+["']node:/);
      expect(text).not.toMatch(/(?:import|require)\s*\(?\s*["']node:/);
      expect(text).not.toMatch(/\b(document|window|navigator)\./);
    });
  }
});
