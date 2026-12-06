import { describe, expect, it } from "vitest";
import { CUE_TEXT, cueSchedule, type Lang } from "./cues";

describe("cueSchedule", () => {
  it("gives hold, 3, 2, 1 before the recording and relax at the end (en)", () => {
    expect(cueSchedule(30, "en")).toEqual([
      { atS: -4, text: "Hold" },
      { atS: -3, text: "three" },
      { atS: -2, text: "two" },
      { atS: -1, text: "one" },
      { atS: 30, text: "Relax" },
    ]);
  });

  it("uses the Romanian texts for ro", () => {
    expect(cueSchedule(10, "ro")).toEqual([
      { atS: -4, text: "Nemișcat" },
      { atS: -3, text: "trei" },
      { atS: -2, text: "doi" },
      { atS: -1, text: "unu" },
      { atS: 10, text: "Relaxați" },
    ]);
  });

  it("places the relax cue at the given duration", () => {
    const s = cueSchedule(45.5, "en");
    expect(s[s.length - 1]).toEqual({ atS: 45.5, text: "Relax" });
  });
});

describe("CUE_TEXT", () => {
  const langs: Lang[] = ["ro", "en"];

  it("has the exact Romanian constants", () => {
    expect(CUE_TEXT.ro).toEqual({
      hold: "Nemișcat",
      three: "trei",
      two: "doi",
      one: "unu",
      relax: "Relaxați",
    });
  });

  it("has non-empty strings for every cue in both languages", () => {
    for (const lang of langs) {
      for (const text of Object.values(CUE_TEXT[lang])) {
        expect(text.length).toBeGreaterThan(0);
      }
    }
  });

  it("uses comma-below (U+0219, U+021B), never cedilla (U+015F, U+0163)", () => {
    for (const text of Object.values(CUE_TEXT.ro)) {
      expect(text).not.toMatch(/[şţ]/);
    }
    expect(CUE_TEXT.ro.hold).toContain("ș");
    expect(CUE_TEXT.ro.relax).toContain("ț");
  });
});
