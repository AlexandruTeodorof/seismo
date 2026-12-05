import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Test helper: load fixtures/reference/<name>.json (path resolved relative to this file). */
export function loadFixture(name: string): any {
  const url = new URL("../../../fixtures/reference/" + name + ".json", import.meta.url);
  return JSON.parse(readFileSync(fileURLToPath(url), "utf8"));
}
