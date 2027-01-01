import { describe, expect, it } from "vitest";
import { type LookColors, getLookSheet } from "./company-look";
import { getContrast } from "./hex-color";

const READABLE = 4.5;
const VISIBLE = 3;

const PAPER = "@media print";

function toSheet(colors: LookColors): string {
  return getLookSheet(
    {
      colors,
      corner: 10,
      dark: null,
      text: { font: null, kind: "sans" },
      title: { font: null, kind: "sans", tracking: 0, weight: 600 },
    },
    ":root",
  );
}

function readVariables(rules = ""): Record<string, string> {
  return Object.fromEntries(
    [...rules.matchAll(/(?<name>--[\w-]+):(?<value>[^;}]+)/gu)].map(({ groups }) => [
      groups?.name ?? "",
      groups?.value ?? "",
    ]),
  );
}

const toVariables = (colors: LookColors) => readVariables(toSheet(colors).split(PAPER)[0]);

function toButton(button: string) {
  const look = toVariables({ button, page: "#ffffff", text: "#111111" });
  return { fill: look["--primary"], words: look["--primary-foreground"] };
}

/** Colors of real websites, and a few nobody could read as they are. */
const LOOKS: Record<string, LookColors> = {
  "a black page with white buttons": { button: "#e5e5e6", page: "#08090a", text: "#f7f8f8" },
  "a blue a shade too light for white": { button: "#117af3", page: "#ffffff", text: "#29353c" },
  "a cream page with a black button": { button: "#071a31", page: "#fcfbf8", text: "#071a31" },
  "a lavender page": { button: "#000000", page: "#8d93d9", text: "#000000" },
  "a mid gray for everything": { button: "#808080", page: "#808080", text: "#808080" },
  "a neon green": { button: "#9fe870", page: "#ffffff", text: "#0e0f0c" },
  "an orange": { button: "#ff4800", page: "#ffffff", text: "#1f1f1f" },
  "faint text": { button: "#1f6b57", page: "#fbf7ef", text: "#d8d2c4" },
  "text of the page's own color": { button: "#ffffff", page: "#ffffff", text: "#ffffff" },
  yellow: { button: "#ffe01b", page: "#ffffff", text: "#000000" },
};

describe(getLookSheet, () => {
  it.each(Object.entries(LOOKS))("can be read and seen on every part: %s", (_, colors) => {
    const look = toVariables(colors);
    const read = (name: string) => look[`--${name}`] ?? "";
    const { page } = colors;

    const words = [
      getContrast(read("foreground"), page),
      getContrast(read("foreground"), read("muted")),
      getContrast(read("muted-foreground"), page),
      getContrast(read("muted-foreground"), read("muted")),
      getContrast(read("faint"), page),
      getContrast(read("primary-foreground"), read("primary")),
      getContrast(read("primary-foreground"), read("primary-hover")),
      getContrast(read("viz-accent-text"), page),
    ];

    expect(Math.min(...words)).toBeGreaterThanOrEqual(READABLE);
    expect(getContrast(read("progress"), page)).toBeGreaterThanOrEqual(VISIBLE);
    expect(getContrast(read("ring"), page)).toBeGreaterThanOrEqual(VISIBLE);
  });

  it("puts a dark page on white paper, in words that can be read there", () => {
    const [, paper] = toSheet({ button: "#e5e5e6", page: "#08090a", text: "#f7f8f8" }).split(PAPER);
    const { "--background": page = "", "--foreground": words = "" } = readVariables(paper);

    expect(page).toBe("#ffffff");
    expect(getContrast(words, page)).toBeGreaterThanOrEqual(READABLE);
    expect(toSheet({ button: "#000000", page: "#ffffff", text: "#111111" })).not.toContain(PAPER);
  });

  it("keeps a button in its company's color, under the words its own site puts there", () => {
    expect(toButton("#533afd")).toStrictEqual({ fill: "#533afd", words: "#ffffff" });
    expect(toButton("#ffe01b")).toStrictEqual({ fill: "#ffe01b", words: "#000000" });

    // A shade darker, which nobody sees, or the words couldn't be white.
    expect(toButton("#117af3")).toMatchObject({ words: "#ffffff" });
  });
});
