import { describe, it, expect } from "vitest";
import { ANALYSIS_FS, FINGERS } from "./types";

describe("types", () => {
  it("has analysis sample rate 64", () => {
    expect(ANALYSIS_FS).toBe(64);
  });
  it("lists fingers in order", () => {
    expect([...FINGERS]).toEqual(["thumb", "index", "middle", "ring", "little"]);
  });
});
