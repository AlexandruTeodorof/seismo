import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { FONTS, sampleHistory } from "../test/report";
import { Translator } from "../ui/i18n";
import { makeReport } from "./report";


describe("makeReport", () => {
  for (const lang of ["en", "ro"] as const) {
    it(`makes a whole PDF in ${lang}, Romanian letters included, with a before and after comparison`, async () => {
      const bytes = await makeReport(sampleHistory(), { period: { from: "2026-12-01", to: "2026-12-31" }, compareId: "m", part: "middle", name: "Ștefan Țăranu", today: "2026-12-31", appVersion: "test" }, new Translator(lang), FONTS);
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBeGreaterThanOrEqual(3);
      expect(doc.getTitle()).toBe(lang === "ro" ? "Măsurători ale tremorului" : "Tremor measurements");
    });
  }

  it("makes a PDF for a period with no scans", async () => {
    const bytes = await makeReport({ scans: [], series: [], milestones: [] }, { period: { preset: "week" }, compareId: null, part: "middle", name: "", today: "2026-12-31", appVersion: "test" }, new Translator("en"), FONTS);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
  });
});
