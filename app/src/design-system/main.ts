// /design-system: every part of the app, built from the same code the screens use. Add each new part here.
import "../ui/seismo.css";
import { planSteps, placements, POSES } from "../capture/poses";
import { badge, button, card, countdown, dots, iconButton, inputField, mark, metricTable, overlay, ratingScale, recordButton, periodPicker, scanCard, segmented, selectField, sheet, stepRow, textField, timelineRow } from "../ui/components";
import { h, type Child } from "../ui/dom";
import { ghostPoints } from "../capture/ghost";
import { ghostHand, placeGhost, poseTile } from "../ui/ghostHand";
import { handLines } from "../ui/handLines";
import { trendChart } from "../ui/trendChart";
import { pageTranslator, type Key } from "../ui/i18n";
import { icon, ICON_NAMES } from "../ui/icons";
import { langSwitch } from "../ui/langSwitch";
import { wordmark } from "../ui/wordmark";

const tr = pageTranslator();
const root = document.getElementById("app")!;

const COLOURS: [string, string, string][] = [
  ["Night", "#0A0F12", "--sm-night"], ["Surface", "#10181C", "--sm-surface"], ["Line", "#1D282D", "--sm-line"],
  ["Signal mint", "#49E2B4", "--sm-mint"], ["Ice", "#9CCBFF", "--sm-ice"], ["White", "#FFFFFF", "--sm-white"], ["Mute", "#8A979C", "--sm-mute"],
  ["Amber", "#F2B84B", "--sm-amber"], ["Coral", "#FF7A6B", "--sm-coral"], ["Mist", "#F2F6F5", "--sm-mist"],
  ["Deep mint", "#087A5C", "--sm-deep-mint"], ["Deep ice", "#2C6FB7", "--sm-deep-ice"], ["Deep amber", "#8A5A00", "--sm-deep-amber"], ["Slate", "#55636A", "--sm-slate"],
];
const DARK = new Set(["#0A0F12", "#10181C", "#1D282D", "#087A5C", "#2C6FB7", "#8A5A00", "#55636A"]);

const TYPE: [string, string, string][] = [
  ["sm-title", "Ține mâna nemișcată", "Inter 700 · 28/32"],
  ["sm-heading", "Right hand, fingers up", "Inter 600 · 20/26"],
  ["sm-body", "Hold still for 30 seconds. The phone stays where it is.", "Inter 400 · 16/24"],
  ["sm-small", "Saved on this device. Nothing is sent anywhere.", "Inter 400 · 14/20 · mute"],
  ["sm-label", "Mâna dreaptă · degete în sus", "JetBrains Mono 600 · 11/16 · caps"],
];

const CAMERA = "background:radial-gradient(circle at 55% 40%,#4a4640,#1c1a17 78%);border-radius:16px;padding:16px";
const cap = (text: string) => h("p", { class: "sm-label" }, text);
const row = (...c: Child[]) => h("div", { style: "display:flex;flex-wrap:wrap;gap:16px;align-items:center" }, ...c);
const grid = (min: number, ...c: Child[]) => h("div", { style: `display:grid;grid-template-columns:repeat(auto-fill,minmax(${min}px,1fr));gap:16px;align-items:start` }, ...c);
const pair = (...c: Child[]) => h("div", { style: "display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:24px;align-items:baseline" }, ...c);
const item = (label: string, ...c: Child[]) => h("div", { class: "sm-stack" }, ...c, cap(label));

function section(title: Key, fromKit: boolean, ...body: Child[]): HTMLElement {
  return h(
    "section",
    { style: "display:flex;flex-direction:column;gap:16px;padding-top:28px;border-top:1px solid var(--sm-border)" },
    row(h("h2", { class: "sm-heading" }, tr.t(title)), badge({ text: tr.t(fromKit ? "dsFromKit" : "dsAdded"), tone: fromKit ? "mute" : undefined })),
    ...body,
  );
}

function ghostSample(hand: "right" | "left", matched: boolean): HTMLElement {
  const g = ghostHand(hand, matched).el;
  g.style.position = "static";
  g.style.width = "150px";
  g.style.height = "225px";
  return item(`${tr.t(hand === "right" ? "rightHand" : "leftHand")} · ${tr.t(matched ? "inPlace" : "waiting")}`,
    h("div", { style: `${CAMERA};display:flex;justify-content:center` }, g));
}

/** The ghosts of a step on a camera-sized box, as the scan places them. */
function scanSample(step: (typeof STEPS)[number], w: number, ht: number, matched: boolean): HTMLElement {
  const stage = h("div", { style: `position:relative;width:${w}px;height:${ht}px;border-radius:16px;overflow:hidden;background:radial-gradient(circle at 55% 40%,#4a4640,#1c1a17 78%)` });
  for (const p of placements(step, w, ht)) {
    const g = ghostHand(p.hand, matched);
    placeGhost(g.el, p, w, ht);
    stage.append(g.el);
  }
  return item(`${step.pose} · ${step.hand} · ${w > ht ? "sideways" : "upright"}`, stage);
}
/** The tracking lines over a fingers-up ghost, as the scan draws them while the hand is lined up. */
function linesSample(w: number, ht: number): HTMLElement {
  const step = { pose: "fingers_up", hand: "right" } as const;
  const stage = h("div", { style: `position:relative;width:${w}px;height:${ht}px;border-radius:16px;overflow:hidden;background:radial-gradient(circle at 55% 40%,#4a4640,#1c1a17 78%)` });
  const [p] = placements(step, w, ht);
  const g = ghostHand("right", false);
  placeGhost(g.el, p!, w, ht);
  // a hand a little off its ghost, in MediaPipe's unmirrored coordinates
  const size = Math.hypot((p!.knuckle[0] - p!.wrist[0]) * (w / ht), p!.knuckle[1] - p!.wrist[1]) * 0.9;
  const xy = ghostPoints("right", w / ht, { wristX: 1 - p!.wrist[0] + 0.04, wristY: p!.wrist[1] - 0.02, handSize: size });
  const lines = handLines();
  Object.assign(lines.el.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
  stage.append(g.el, lines.el);
  requestAnimationFrame(() => lines.draw([{ label: "right", score: 1, xy }], w * 2, ht * 2));
  return item("handLines() · right hand", stage);
}
const STEPS = planSteps("together").filter((s) => s.hand !== "left");

function render(): void {
  const t = tr.t.bind(tr);
  const c23 = countdown(30, "right");
  c23.set(23);
  const c9 = countdown(30, "left");
  c9.set(9);
  root.className = "";
  root.style.cssText = "max-width:1200px;margin:0 auto;padding:40px 24px 64px;display:flex;flex-direction:column;gap:32px";
  root.replaceChildren(
    h("header", { class: "sm-header" }, wordmark({ height: 30 }), langSwitch(tr)),
    h("div", { class: "sm-stack" }, h("h1", { class: "sm-title" }, t("dsTitle")), h("p", { class: "sm-body is-mute", style: "max-width:760px" }, t("dsIntro"))),

    section("dsColour", true,
      h("p", { class: "sm-small" }, t("dsColourNote")),
      grid(140, ...COLOURS.map(([name, hex, token]) =>
        h("div", { style: `height:120px;border-radius:16px;padding:12px;display:flex;flex-direction:column;justify-content:flex-end;background:${hex};color:${DARK.has(hex) ? "#fff" : "#0A0F12"};box-shadow:inset 0 0 0 1px var(--sm-line)` },
          h("p", { style: "font-weight:700;font-size:14px;line-height:18px" }, name),
          h("p", { class: "sm-num", style: "font-size:12px;line-height:16px" }, hex),
          h("p", { class: "sm-num", style: "font-size:11px;line-height:14px;opacity:.8" }, token)))),
    ),

    section("dsType", true,
      ...TYPE.map(([cls, sample, spec]) => pair(h("p", { class: cls }, sample), cap(`.${cls} · ${spec}`))),
      pair(h("p", { class: "sm-num", style: "font-size:44px;line-height:48px" }, "5.8", h("span", { class: "sm-unit" }, "Hz")), cap(".sm-num · .sm-unit · JetBrains Mono 600")),
      row(wordmark(), h("div", { style: "background:var(--sm-mist);padding:10px 14px;border-radius:12px;display:inline-flex" }, wordmark({ tone: "on-light" })), cap("wordmark() · ≥ 120 px")),
    ),

    section("dsButtons", true,
      row(
        button({ label: t("startScan") }),
        button({ label: t("startScan"), icon: "scan" }),
        button({ label: "Save", size: "small" }),
        button({ label: "Record again", variant: "secondary" }),
        button({ label: "Skip this pose", variant: "ghost" }),
        button({ label: t("startScan"), disabled: true }),
      ),
      row(
        item(".sm-rec · ready", recordButton("ready", "Start recording").el),
        item(".sm-rec.armed", recordButton("armed", "Cancel").el),
        item(".sm-rec.on", recordButton("on", "Stop").el),
        h("div", { style: CAMERA }, row(iconButton({ icon: "close", label: "Close" }), button({ label: "Skip", size: "small", icon: "arrow", onCamera: true }))),
      ),
    ),

    section("dsBadges", true,
      row(
        badge({ text: "REC 00:12", tone: "right", dot: true }),
        badge({ text: "Measured", icon: "check" }),
        badge({ text: "Gaps · not measured", tone: "flag", icon: "flag" }),
        badge({ text: "Saved on this device", tone: "mute" }),
        badge({ text: t("rightHand"), tone: "right", dot: true }),
        badge({ text: t("leftHand"), tone: "left", dot: true }),
        badge({ text: "Sample data", tone: "mute" }),
      ),
    ),

    section("dsIcons", true,
      grid(104, ...ICON_NAMES.map((n) => card(h("div", { class: "sm-stack", style: "align-items:center" }, h("span", { class: "is-right" }, icon(n, 28)), h("p", { class: "sm-label", style: "text-transform:none;letter-spacing:0" }, n))))),
    ),

    section("dsInputs", false,
      grid(320,
        item("ratingScale()", ratingScale({ label: "0–10" }).el),
        item("segmented()", h("div", { class: "sm-stack" },
          segmented({ label: "Pointing", options: [{ value: true, text: "Both hands together" }, { value: false, text: "One hand at a time" }], value: true }).el,
          segmented({ label: "Length", options: [{ value: 30, text: "30 s" }, { value: 60, text: "60 s" }], value: 30 }).el)),
        item("textField() · langSwitch()", h("div", { class: "sm-stack" }, textField({ id: "ds-note", label: "Note · optional", placeholder: "Sleep, coffee, stress, medicine…" }).el, langSwitch(tr))),
      ),
    ),

    section("dsStatus", false,
      grid(240,
        item("dots()", dots(7, 2).el),
        item("mark()", row(mark("right"), mark("left"), mark("right", "hollow"), mark("left", "hollow"), mark("flag"))),
        item("countdown()", row(c23.el, c9.el)),
        item("card() · overlay()", h("div", { class: "sm-stack" },
          card(h("p", { style: "font-weight:600" }, "Card"), h("p", { class: "sm-small" }, "Surface, 1 px line, 20 px corners.")),
          h("div", { style: CAMERA }, overlay(h("p", { class: "sm-heading" }, "Move a little closer"), h("p", { class: "sm-small", style: "color:#C5CED1" }, "One instruction at a time."))))),
      ),
    ),

    section("dsGhost", false,
      grid(200, ghostSample("right", false), ghostSample("right", true), ghostSample("left", false), ghostSample("left", true)),
      cap("placeGhost() · the four poses, upright"),
      grid(200, ...STEPS.slice(0, 4).map((st, i) => scanSample(st, 180, 320, i % 2 === 1))),
      cap("placeGhost() · sideways"),
      grid(330, ...STEPS.slice(0, 4).map((st, i) => scanSample(st, 320, 180, i % 2 === 1))),
      cap("handLines() · the tracking lines while the hand is lined up (hidden while recording)"),
      grid(200, linesSample(180, 320)),
      cap("poseTile()"),
      row(...POSES.map((pose) => poseTile({ pose, hand: pose === "pointing" ? "both" : "right" })), poseTile({ pose: "fingers_up", hand: "left" })),
    ),

    section("dsScan", false,
      grid(320,
        item("stepRow()", card(
          stepRow({ mark: mark("right"), title: "Fingers up · Right hand", status: badge({ text: "Measured", icon: "check" }), action: button({ label: "Redo", size: "small", variant: "ghost" }) }),
          stepRow({ mark: mark("left", "hollow"), title: "Arm out, palm down · Left hand", sub: "Different framing", status: badge({ text: "Measured", icon: "check" }) }),
          stepRow({ mark: mark("flag"), title: "Rest · Right hand", sub: "check which hand you used", status: badge({ text: "Not measured", tone: "flag", icon: "flag" }) }),
          stepRow({ mark: mark("right", "hollow"), title: "Fingers pointing · Both hands", status: badge({ text: "Skipped", tone: "mute" }) }),
        )),
        item("sheet()", h("div", { style: "position:relative;height:260px;border-radius:16px;overflow:hidden;transform:translateZ(0)" },
          (() => {
            const s = sheet({ title: "End the scan?", body: "The recordings already made are kept.", actions: [{ label: "End scan" }, { label: "Keep going", variant: "secondary" }] });
            s.style.position = "absolute";
            return s;
          })())),
        item(".sm-btn.on-camera", h("div", { style: CAMERA }, row(
          button({ label: "Skip", size: "small", icon: "arrow", onCamera: true }),
          button({ label: "Start anyway", size: "small", onCamera: true }),
        ))),
      ),
    ),

    section("dsHistory", false,
      grid(320,
        item("scanCard()", scanCard({
          date: "Thu 24 Dec · 08:12", ratingLabel: "Your rating", rating: 5, note: "Slept badly, two coffees",
          poses: [
            { icon: "pose-fingers-up", label: "", marks: [mark("right"), mark("left")] },
            { icon: "pose-arm-out", label: "", marks: [mark("right", "hollow"), mark("left")] },
            { icon: "pose-rest", label: "", marks: [mark("flag"), mark("left")] },
            { icon: "pose-fingers-pointing", label: "", marks: [mark("mute"), mark("mute")] },
          ],
        })),
        item("timelineRow()", h("div", { class: "sm-list" },
          timelineRow({ icon: "flag", date: "21 Dec", title: "Injection", sub: "Botox · 50 U", onClick: () => {} }),
          timelineRow({ icon: "flag", date: "22 Dec", title: "Neurologist visit", sub: "Dr. A" }))),
        item("mark() · right, left, hollow, flag, mute", row(mark("right"), mark("left"), mark("right", "hollow"), mark("flag"), mark("mute"))),
        item("metricTable()", card(metricTable({
          head: ["Where", "Frequency", "Movement"],
          rows: ([["Thumb · less certain", "6.0", "1.1"], ["Index", "6.1", "0.3"], ["Middle", "6.0", "2.8"], ["Ring", "6.0", "3.1"], ["Little", "5.9", "2.6"], ["Wrist · whole hand", "6.0", "0.4"]] as const).map(([f, hz, pct]) => [f, h("span", null, hz, h("span", { class: "sm-cell-unit" }, "Hz")), h("span", null, pct, h("span", { class: "sm-cell-unit" }, "% of hand"))]),
        }))),
        item("inputField() · selectField()", h("div", { class: "sm-stack", style: "gap:14px" },
          inputField({ id: "ds-date", label: "Date", type: "date", value: "2026-12-21" }).el,
          selectField({ id: "ds-type", label: "What happened", value: "injection", options: [{ value: "injection", text: "Injection" }, { value: "visit", text: "Neurologist visit" }] }).el,
          inputField({ id: "ds-name", label: "Name · optional", placeholder: "e.g. Botox, propranolol" }).el)),
      ),
    ),
    section("dsGraphs", true,
      grid(340,
        item(".sm-h2 · trendChart() · movement, log scale · sample data, not a recording", h("div", { class: "sm-stack", style: "gap:10px" }, h("h2", { class: "sm-h2" }, "Middle · Fingers up"), sampleMovement())),
        item("trendChart() · rating, 0 to 10 · sample data", sampleRating()),
        item("trendChart() · empty", trendChart({ ...CHART_TEXT, ariaLabel: "Movement", log: true, lines: [], marks: [], format: (v) => `${v}` }).el),
        item("periodPicker()", h("div", { class: "sm-stack", style: "gap:14px" },
          periodPicker({ id: "ds-p1", label: "Period shown", texts: PERIOD_TEXT, fromLabel: "From", toLabel: "To", bothDates: "Pick both dates.", value: "month" }).el,
          periodPicker({ id: "ds-p2", label: "Usual range from", texts: PERIOD_TEXT, fromLabel: "From", toLabel: "To", bothDates: "Pick both dates.", value: "dates", from: "2026-12-01", to: "2026-12-20" }).el)),
      ),
    ),
  );
}

// ---- sample charts: invented numbers, labelled as such ----
const PERIOD_TEXT = { week: "Week", month: "Month", year: "Year", all: "All", dates: "Dates" };
const CHART_TEXT = {
  dateLabel: (at: number) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(at),
  dayTick: (at: number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(at), emptyText: "No scans with this pose in this period.", hint: "Touch the chart to read a scan." };
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 8);
const wave = (i: number, base: number, k: number) => base * (1 + 0.25 * Math.sin(i * k));

function sampleMovement(): HTMLElement {
  const right = Array.from({ length: 28 }, (_, i) => ({ at: T0 + i * DAY, value: wave(i, i < 18 ? 2.4 : 1.2, 1.3), hollow: i === 9 || i === 22 }));
  const left = Array.from({ length: 28 }, (_, i) => ({ at: T0 + i * DAY, value: wave(i, 0.35, 0.9), hollow: false }));
  return trendChart({
    ...CHART_TEXT,
    ariaLabel: "Sample: movement of the middle finger, both hands",
    log: true,
    format: (v) => `${v < 1 ? v.toFixed(2) : v.toFixed(1)}%`,
    lines: [
      { key: "right", label: "R", points: right, band: { low: 2.0, high: 2.8, median: 2.4 } },
      { key: "left", label: "L", points: left, band: { low: 0.3, high: 0.4, median: 0.35 } },
    ],
    marks: [{ at: T0 + 17.5 * DAY, label: "Injection" }],
  }).el;
}

function sampleRating(): HTMLElement {
  const pts = Array.from({ length: 28 }, (_, i) => ({ at: T0 + i * DAY, value: Math.round(wave(i, i < 18 ? 6 : 4, 0.7)), hollow: false }));
  return trendChart({
    ...CHART_TEXT,
    ariaLabel: "Sample: rating",
    log: false,
    yRange: [0, 10],
    height: 140,
    format: (v) => String(Math.round(v)),
    lines: [{ key: "rating", label: "Rating", points: pts }],
    marks: [{ at: T0 + 17.5 * DAY, label: "Injection" }],
  }).el;
}

tr.onChange(render);
render();
