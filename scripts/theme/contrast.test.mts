import { describe, expect, it } from "vitest";
import { type Rgba, over } from "./color.mts";
import { type Mode, modePalette, resolveColor, seeThroughColor } from "./palette.mts";
import { readPalette } from "./read-palette.mts";
import { subjectPalette } from "./subject-palette.mts";

const WCAG = {
  blueWeight: 0.0722,
  flare: 0.05,
  gamma: 2.4,
  gammaOffset: 0.055,
  gammaScale: 1.055,
  greenWeight: 0.7152,
  linearScale: 12.92,
  linearThreshold: 0.04045,
  redWeight: 0.2126,
};

const MINIMUM_TEXT_CONTRAST = 4.5;
const MINIMUM_MORE_CONTRAST = 7;

function linear(channel: number): number {
  return channel <= WCAG.linearThreshold
    ? channel / WCAG.linearScale
    : ((channel + WCAG.gammaOffset) / WCAG.gammaScale) ** WCAG.gamma;
}

function luminance(color: Rgba): number {
  return (
    WCAG.redWeight * linear(color.red) +
    WCAG.greenWeight * linear(color.green) +
    WCAG.blueWeight * linear(color.blue)
  );
}

function contrastRatio({ background, foreground }: { background: Rgba; foreground: Rgba }): number {
  const first = luminance(foreground);
  const second = luminance(background);

  return (Math.max(first, second) + WCAG.flare) / (Math.min(first, second) + WCAG.flare);
}

const { palette, posterField, subjects, tokens } = readPalette();
const modes: Mode[] = ["light", "dark", "lightMoreContrast", "darkMoreContrast"];
const surfaces = ["background", "card", "muted"];

/**
 * Where each step's words sit: every row, menu and band, and for the two stronger steps the
 * learner's pick (a picked row's second line) and the third step (a highlighted search result).
 */
const PAGE_SURFACES = [...surfaces, "popover", "ground"];
const PICK_SURFACES = [...PAGE_SURFACES, "selected-tint", "surface-3"];

const TEXT_SURFACES = {
  faint: PAGE_SURFACES,
  foreground: PICK_SURFACES,
  "muted-foreground": PICK_SURFACES,
};

/** Words are AA in the regular theme and AAA when more contrast is asked for. */
function textMinimum(mode: Mode): number {
  return mode.endsWith("MoreContrast") ? MINIMUM_MORE_CONTRAST : MINIMUM_TEXT_CONTRAST;
}

/** Every role as the apps get it, subjects' as `subject-<name>-text` and `subject-<name>-tint`. */
function modeColors(mode: Mode): Map<string, Rgba> {
  const lookup = { palette, tokens: tokens[mode] };
  const colors = modePalette(lookup);

  for (const [name, subjectModes] of subjects) {
    for (const [role, color] of subjectPalette({ ...lookup, subject: subjectModes[mode] })) {
      colors.set(role.replace("subject", `subject-${name}`), color);
    }
  }

  return colors;
}

function pick(colors: Map<string, Rgba>, name: string): Rgba {
  const color = colors.get(name);

  if (!color) {
    throw new Error(`No ${name} role`);
  }

  return color;
}

const pairs = modes.flatMap((mode) =>
  Object.entries(TEXT_SURFACES).flatMap(([text, textSurfaces]) =>
    textSurfaces.map((surface) => ({
      minimum: textMinimum(mode),
      mode,
      ratio: contrastRatio({
        background: resolveColor({ name: surface, palette, tokens: tokens[mode] }),
        foreground: resolveColor({ name: text, palette, tokens: tokens[mode] }),
      }),
      surface,
      text,
    })),
  ),
);

describe("neutral text accessibility", () => {
  it.each(pairs)("$mode: $text on $surface meets $minimum:1", ({ minimum, ratio }) => {
    expect(ratio).toBeGreaterThanOrEqual(minimum);
  });
});

// The page and sheet use background. A native plain list outside a sheet uses system white or black.
const MINIMUM_QUIET_FILL = 1.1;
const MINIMUM_STRONG_LINE = 3;

describe.each(modes)("%s list and sheet surfaces", (mode) => {
  const lookup = { palette, tokens: tokens[mode] };
  const channel = mode.startsWith("dark") ? 0 : 1;

  const grounds = {
    list: { alpha: 1, blue: channel, green: channel, red: channel },
    sheet: seeThroughColor({ ...lookup, name: "background" }),
  };

  it("keeps the sheet opaque over any page", () => {
    expect(grounds.sheet.alpha).toBe(1);
  });

  it.each(["muted", "secondary", "selected-tint", "surface-3", "border", "input"])(
    "keeps %s visible",
    (name) => {
      const fill = seeThroughColor({ ...lookup, name });
      const strong = (name === "border" || name === "input") && mode.endsWith("MoreContrast");

      for (const background of Object.values(grounds)) {
        const ratio = contrastRatio({ background, foreground: over(fill, background) });

        expect(ratio).toBeGreaterThanOrEqual(strong ? MINIMUM_STRONG_LINE : MINIMUM_QUIET_FILL);
      }
    },
  );

  it("keeps the disabled main action readable", () => {
    const ratio = contrastRatio({
      background: resolveColor({ ...lookup, name: "secondary" }),
      foreground: resolveColor({ ...lookup, name: "muted-foreground" }),
    });

    expect(ratio).toBeGreaterThanOrEqual(MINIMUM_TEXT_CONTRAST);
  });
});

/**
 * A quiet step stays a step away from the text color in every mode, more contrast included, so a
 * field's example never reads as words the learner typed.
 */
const MINIMUM_STEP_APART = 2;

const steps = modes.flatMap((mode) =>
  ["muted-foreground", "faint"].map((text) => ({
    mode,
    ratio: contrastRatio({
      background: resolveColor({ name: "foreground", palette, tokens: tokens[mode] }),
      foreground: resolveColor({ name: text, palette, tokens: tokens[mode] }),
    }),
    text,
  })),
);

describe("text steps", () => {
  it.each(steps)("$mode: $text stays apart from foreground", ({ ratio }) => {
    expect(ratio).toBeGreaterThanOrEqual(MINIMUM_STEP_APART);
  });

  it.each(modes)("%s: faint is the quietest step", (mode) => {
    const [muted, faint] = steps.filter((step) => step.mode === mode).map((step) => step.ratio);

    expect(faint).toBeGreaterThan(muted ?? Number.POSITIVE_INFINITY);
  });
});

// Words in a color sit on the neutral surfaces and on their own color's tint (a checked answer's
// "Correct", a subject's label), laid on the page as the apps draw it.
const coloredPairs = modes.flatMap((mode) => {
  const colors = modeColors(mode);

  return [...colors.keys()]
    .filter((name) => name.endsWith("-text"))
    .flatMap((text) => {
      const tint = text.replace(/-text$/u, "-tint");
      const grounds = colors.has(tint) ? [...surfaces, tint] : surfaces;

      return grounds.map((ground) => ({
        ground,
        minimum: textMinimum(mode),
        mode,
        ratio: contrastRatio({ background: pick(colors, ground), foreground: pick(colors, text) }),
        text,
      }));
    });
});

describe("colored text accessibility", () => {
  it.each(coloredPairs)("$mode: $text on $ground meets $minimum:1", ({ minimum, ratio }) => {
    expect(ratio).toBeGreaterThanOrEqual(minimum);
  });
});

/**
 * The heaviest tint words sit on is a fifth of a color (a destructive button's hover, a SQL result's
 * row, a failing sample). A tint takes one of these colors, never a `-text` role, so a meaning's
 * words stay AA on any of them over any surface, in every mode: across hues and on `muted` too. A
 * subject's name sits only on its own tint, checked above.
 */
const WORD_TINT_SHARE = 0.2;

const TINT_COLORS = [
  "success",
  "destructive",
  "warning",
  "brain",
  "energy",
  "viz-accent",
  "viz-secondary",
  "viz-highlight",
  "kind-review",
  "kind-mock",
  "kind-conversation",
  "kind-mind-map",
];

const tintedPairs = modes.flatMap((mode) => {
  const colors = modeColors(mode);

  return [...colors.keys()]
    .filter((name) => name.endsWith("-text") && !name.startsWith("subject-"))
    .flatMap((text) =>
      surfaces.flatMap((surface) =>
        TINT_COLORS.map((tint) => ({
          mode,
          ratio: contrastRatio({
            background: over(
              { ...pick(colors, tint), alpha: WORD_TINT_SHARE },
              pick(colors, surface),
            ),
            foreground: pick(colors, text),
          }),
          surface,
          text,
          tint,
        })),
      ),
    );
});

describe("colored text on any tint", () => {
  it.each(tintedPairs)(
    "$mode: $text on a fifth of $tint over $surface meets WCAG AA",
    ({ ratio }) => {
      expect(ratio).toBeGreaterThanOrEqual(MINIMUM_TEXT_CONTRAST);
    },
  );
});

/** Fills past that rule, and neutral words on a tint, each as a screen draws it. */
const FILLS: { fill: string; modes?: Mode[]; share: number; text: string; where: string }[] = [
  { fill: "brain-text", share: 1, text: "background", where: "the earned missions reward" },
  { fill: "secondary", share: 1, text: "foreground", where: "a secondary button's label" },
  {
    fill: "destructive",
    modes: ["dark", "darkMoreContrast"],
    share: 0.3,
    text: "destructive-text",
    where: "a destructive button's hover in dark",
  },
  {
    fill: "success",
    share: 0.1,
    text: "muted-foreground",
    where: "NULL in a SQL result's missing row",
  },
  {
    fill: "destructive",
    share: 0.1,
    text: "muted-foreground",
    where: "NULL in a SQL result's extra row",
  },
];

const filledPairs = modes.flatMap((mode) => {
  const colors = modeColors(mode);

  return FILLS.filter((entry) => !entry.modes || entry.modes.includes(mode)).flatMap(
    ({ fill, share, text, where }) =>
      ["background", "card"].map((surface) => ({
        minimum: textMinimum(mode),
        mode,
        ratio: contrastRatio({
          background: over({ ...pick(colors, fill), alpha: share }, pick(colors, surface)),
          foreground: pick(colors, text),
        }),
        surface,
        where,
      })),
  );
});

describe("words on a fill", () => {
  it.each(filledPairs)("$mode: $where over $surface meets $minimum:1", ({ minimum, ratio }) => {
    expect(ratio).toBeGreaterThanOrEqual(minimum);
  });
});

/** The update screen's headline is at least 20 points and bold, which WCAG counts as large. */
const MINIMUM_LARGE_TEXT_CONTRAST = 3;

const posterPairs = modes.flatMap((mode) =>
  ["poster-text", "poster-accent"].flatMap((text) =>
    ["poster-start", "poster-middle", "poster-end"].map((ground) => ({
      ground,
      minimum: mode.endsWith("MoreContrast") ? MINIMUM_TEXT_CONTRAST : MINIMUM_LARGE_TEXT_CONTRAST,
      mode,
      ratio: contrastRatio({
        background: pick(posterField[mode], ground),
        foreground: pick(posterField[mode], text),
      }),
      text,
    })),
  ),
);

describe("the update screen's blue field", () => {
  it.each(posterPairs)("$mode: $text on $ground meets $minimum:1", ({ minimum, ratio }) => {
    expect(ratio).toBeGreaterThanOrEqual(minimum);
  });
});
