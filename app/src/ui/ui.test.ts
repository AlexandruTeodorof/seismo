// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { placement } from "../capture/poses";
import { badge, button, countdown, dots, iconButton, mark, ratingScale, recordButton, segmented, sheet, stepRow, textField } from "./components";
import { h, svg } from "./dom";
import { ghostHand, ghostMatrix, GHOST_SVG, poseTile } from "./ghostHand";
import { I18N, pickLang, Translator } from "./i18n";
import { icon, ICON_NAMES } from "./icons";
import { wordmark } from "./wordmark";

describe("h", () => {
  it("sets attributes, classes, children and listeners", () => {
    const onClick = vi.fn();
    const el = h("button", { class: "sm-btn primary", type: "button", disabled: false, "aria-label": "Go", onClick }, "Start", 3, null);
    expect(el.className).toBe("sm-btn primary");
    expect(el.getAttribute("type")).toBe("button");
    expect(el.hasAttribute("disabled")).toBe(false);
    expect(el.getAttribute("aria-label")).toBe("Go");
    expect(el.textContent).toBe("Start3");
    el.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("writes true as an empty attribute", () => {
    expect(h("button", { disabled: true }).hasAttribute("disabled")).toBe(true);
  });

  it("makes SVG elements in the SVG namespace", () => {
    expect(svg("path", { d: "M0 0" }).namespaceURI).toBe("http://www.w3.org/2000/svg");
  });
});

describe("icons", () => {
  it("has the brand kit's 20 icons, stroked in currentColor and hidden from screen readers", () => {
    expect(ICON_NAMES).toHaveLength(20);
    for (const name of ICON_NAMES) {
      const el = icon(name, 24);
      expect(el.getAttribute("stroke")).toBe("currentColor");
      expect(el.getAttribute("aria-hidden")).toBe("true");
      expect(el.getAttribute("width")).toBe("24");
      expect(el.querySelector("path")?.getAttribute("d")).toBeTruthy();
    }
  });

  it("mirrors the left hand icon for the right hand", () => {
    expect(icon("hand-right").querySelector("g")?.getAttribute("transform")).toBe("translate(24 0) scale(-1 1)");
    expect(icon("hand-left").querySelector("g")).toBeNull();
  });
});

describe("wordmark", () => {
  it("is labelled and at least 120 px wide (brand minimum)", () => {
    const el = wordmark();
    expect(el.getAttribute("aria-label")).toBe("Seismo");
    expect(Number(el.getAttribute("width"))).toBeGreaterThanOrEqual(120);
  });
});

describe("components", () => {
  it("button: variants, icon, link", () => {
    const b = button({ label: "Start scan", icon: "scan" });
    expect(b.tagName).toBe("BUTTON");
    expect(b.className).toBe("sm-btn primary");
    expect(b.querySelector("svg")).not.toBeNull();
    const a = button({ label: "History", variant: "ghost", size: "small", href: "#history" });
    expect(a.tagName).toBe("A");
    expect(a.className).toBe("sm-btn ghost small");
    expect(button({ label: "x", disabled: true }).className).toContain("disabled");
  });

  it("icon button needs a label", () => {
    expect(iconButton({ icon: "close", label: "Stop the scan" }).getAttribute("aria-label")).toBe("Stop the scan");
  });

  it("record button changes state", () => {
    const r = recordButton("ready", "Start recording");
    expect(r.el.className).toBe("sm-rec");
    r.set("armed", "Cancel");
    expect(r.el.className).toBe("sm-rec armed");
    expect(r.el.getAttribute("aria-label")).toBe("Cancel");
    r.set("on", "Stop");
    expect(r.el.className).toBe("sm-rec on");
  });

  it("badge tones", () => {
    expect(badge({ text: "Right hand", tone: "right", dot: true }).className).toBe("sm-badge is-right");
    expect(badge({ text: "REC", onCamera: true }).className).toBe("sm-badge on-camera");
  });

  it("dots: done, now and to do", () => {
    const d = dots(7, 2);
    const spans = [...d.el.children].map((s) => s.className);
    expect(spans).toEqual(["done", "done", "now", "", "", "", ""]);
    expect(d.el.getAttribute("aria-label")).toBe("3 / 7");
    d.set(7);
    expect([...d.el.children].every((s) => s.className === "done")).toBe(true);
  });

  it("marks", () => {
    expect(mark("right").className).toBe("sm-mark is-right");
    expect(mark("left", "hollow").className).toBe("sm-mark hollow is-left");
    expect(mark("flag").className).toBe("sm-mark flag");
  });

  it("countdown shows the seconds left in the hand's colour", () => {
    const c = countdown(30, "left");
    c.set(23);
    expect(c.el.textContent).toContain("23");
    const ring = c.el.querySelectorAll("circle")[1]!;
    expect(ring.getAttribute("stroke")).toBe("var(--sm-left)");
    expect(Number(ring.getAttribute("stroke-dashoffset"))).toBeCloseTo(2 * Math.PI * 49 * (7 / 30), 1);
  });

  it("segmented: one choice, as radio buttons", () => {
    const onChange = vi.fn();
    const s = segmented({ label: "Length", options: [{ value: 30, text: "30 s" }, { value: 60, text: "60 s" }], value: 30, onChange });
    const [a, b] = [...s.el.querySelectorAll("button")];
    expect(s.el.getAttribute("role")).toBe("radiogroup");
    expect(a!.getAttribute("aria-checked")).toBe("true");
    b!.click();
    expect(onChange).toHaveBeenCalledWith(60);
    expect(b!.className).toBe("is-on");
    expect(a!.getAttribute("aria-checked")).toBe("false");
    expect(s.value).toBe(60);
  });

  it("rating scale starts unset and reports the pick", () => {
    const onChange = vi.fn();
    const r = ratingScale({ label: "Tremor today", onChange });
    const buttons = r.el.querySelectorAll("button");
    expect(buttons).toHaveLength(11);
    expect(r.value).toBeNull();
    expect(r.el.querySelector(".is-on")).toBeNull();
    buttons[4]!.click();
    expect(onChange).toHaveBeenCalledWith(4);
    expect(r.value).toBe(4);
    expect(buttons[4]!.className).toBe("is-on");
  });

  it("text field links its label", () => {
    const f = textField({ id: "note", label: "Note", placeholder: "…" });
    expect(f.el.querySelector("label")?.getAttribute("for")).toBe("note");
    f.input.value = "coffee";
    expect(f.value).toBe("coffee");
  });
});

describe("ghost hand", () => {
  it("is one outline, coloured by state, mirrored for the left hand", () => {
    const g = ghostHand("right");
    expect(g.el.getAttribute("viewBox")).toBe(`0 0 ${GHOST_SVG.width} ${GHOST_SVG.height}`);
    expect(g.el.style.color).toBe("#ffffff");
    g.setMatched(true);
    expect(g.el.style.color).toBe("var(--sm-right)");
    const l = ghostHand("left", true);
    expect(l.el.style.color).toBe("var(--sm-left)");
    expect(l.el.style.transform).toContain("scaleX(-1)");
  });

  it("gives each copy its own gradient ids", () => {
    const a = ghostHand("right").el.querySelector("radialGradient")!.id;
    const b = ghostHand("right").el.querySelector("radialGradient")!.id;
    expect(a).not.toBe(b);
  });
});

describe("i18n", () => {
  it("every string exists in both languages", () => {
    expect(Object.keys(I18N.ro).sort()).toEqual(Object.keys(I18N.en).sort());
    for (const lang of ["ro", "en"] as const) for (const v of Object.values(I18N[lang])) expect(v.trim()).not.toBe("");
  });

  it("picks the stored language, then the browser's, else Romanian", () => {
    expect(pickLang("en", ["ro-RO"])).toBe("en");
    expect(pickLang(null, ["en-GB", "ro"])).toBe("en");
    expect(pickLang(null, ["fr-FR"])).toBe("ro");
    expect(pickLang("xx", [])).toBe("ro");
  });

  it("switching language tells the listeners", () => {
    const tr = new Translator("ro");
    const seen: string[] = [];
    tr.onChange(() => seen.push(tr.t("startScan")));
    tr.set("en");
    expect(seen).toEqual([I18N.en.startScan]);
    expect(tr.lang).toBe("en");
  });
});

describe("placing the ghost", () => {
  const apply = (m: number[], [x, y]: readonly [number, number]) => [m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!];

  for (const pose of ["fingers_up", "arm_out", "pointing"] as const) {
    for (const hand of ["right", "left"] as const) {
      it(`puts the drawing's wrist and middle knuckle on the ${pose} placement, ${hand} hand`, () => {
        const p = placement(pose, hand, 720, 1280);
        const m = ghostMatrix(p, 360, 640);
        const [wx, wy] = apply(m, GHOST_SVG.wrist);
        const [kx, ky] = apply(m, GHOST_SVG.middleKnuckle);
        expect(wx).toBeCloseTo(p.wrist[0] * 360, 4);
        expect(wy).toBeCloseTo(p.wrist[1] * 640, 4);
        expect(kx).toBeCloseTo(p.knuckle[0] * 360, 4);
        expect(ky).toBeCloseTo(p.knuckle[1] * 640, 4);
      });
    }
  }

  it("mirrors the left hand, and stretches the drawing across", () => {
    const det = (m: number[]) => m[0]! * m[3]! - m[1]! * m[2]!;
    expect(det(ghostMatrix(placement("fingers_up", "right", 100, 100), 100, 100))).toBeGreaterThan(0);
    expect(det(ghostMatrix(placement("fingers_up", "left", 100, 100), 100, 100))).toBeLessThan(0);
    // palm down: the back of the hand turned fingers down, not mirrored
    expect(det(ghostMatrix(placement("arm_out", "right", 100, 100), 100, 100))).toBeGreaterThan(0);
    expect(det(ghostMatrix(placement("arm_out", "left", 100, 100), 100, 100))).toBeLessThan(0);
    const down = ghostMatrix(placement("arm_out", "right", 100, 100), 100, 100);
    expect(Math.abs(down[0]!) / Math.abs(down[3]!)).toBeCloseTo(1.65, 2); // across against along
    expect(down[3]!).toBeLessThan(0); // the drawing's fingers (up) point down on the screen
  });

  it("draws one ghost per hand on a pose tile", () => {
    expect(poseTile({ pose: "pointing", hand: "both" }).querySelectorAll("svg.sm-ghost")).toHaveLength(2);
    expect(poseTile({ pose: "rest", hand: "left" }).querySelectorAll("svg.sm-ghost")).toHaveLength(1);
  });
});

describe("sheet and stepRow", () => {
  it("asks, answers and closes", () => {
    const yes = vi.fn();
    const el = sheet({ title: "End?", body: "Kept.", actions: [{ label: "End", onClick: yes }, { label: "Keep going" }] });
    document.body.append(el);
    expect(el.querySelector("[role=dialog]")!.getAttribute("aria-labelledby")).toBe(el.querySelector(".sm-heading")!.id);
    (el.querySelector("button") as HTMLButtonElement).click();
    expect(yes).toHaveBeenCalledOnce();
    expect(document.body.contains(el)).toBe(false);
  });

  it("shows a step's mark, words, status and action", () => {
    const row = stepRow({ mark: mark("right"), title: "Rest", sub: "Different framing", status: badge({ text: "Measured" }), action: button({ label: "Redo" }) });
    expect(row.textContent).toBe("RestDifferent framingMeasuredRedo");
  });
});

describe("Translator.t", () => {
  it("fills in values", () => {
    expect(new Translator("en").t("scanLength", { n: 7, m: 5 })).toBe("7 recordings · about 5 min");
    expect(new Translator("ro").t("poseOf", { n: 2, name: "X" })).toBe("Poziția 2 din 4 · X");
  });
});
