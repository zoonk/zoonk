/**
 * Writes the thin icons a company's lesson can stand under, from Lucide's, as one line each that the
 * web, iPhone and Android draw alike: `pnpm design:cover-icons`. A line has only M, L, C and Z, with
 * full coordinates, since iPhone has no reader for the rest of what an SVG path can say, and Firefox
 * is the browser that can rewrite one that way.
 */
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { firefox } from "@playwright/test";
import { z } from "zod";
import { COVER_ICONS, type CoverIcon } from "../../packages/core/src/brands/lessons/cover-icons.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT = join(ROOT, "packages/core/src/brands/lessons/cover-icon-lines.ts");

const LUCIDE = dirname(
  createRequire(join(ROOT, "packages/ui/package.json")).resolve("lucide-react"),
);

/** Lucide's name, where ours isn't it. */
const NAMES: Partial<Record<CoverIcon, string>> = {
  airplane: "plane",
  ball: "volleyball",
  battery: "battery-medium",
  "beer mug": "beer",
  box: "package",
  broom: "brush-cleaning",
  bullseye: "target",
  "camping tent": "tent",
  "coffee cup": "coffee",
  confetti: "party-popper",
  contract: "file-pen-line",
  "crescent moon": "moon",
  "delivery truck": "truck",
  door: "door-open",
  envelope: "mail",
  "exam paper": "clipboard-check",
  eyeglasses: "glasses",
  "finish flag": "flag",
  "game controller": "gamepad-2",
  gear: "settings",
  "gift box": "gift",
  "heart shape": "heart",
  "hotel bed": "bed-double",
  "id badge": "id-card",
  "layered cake": "cake",
  lifebuoy: "life-buoy",
  "light bulb": "lightbulb",
  "magnifying glass": "search",
  meat: "beef",
  microphone: "mic",
  motorcycle: "motorbike",
  "music note": "eighth-notes",
  "office building": "building-complex",
  "open book": "book-open",
  padlock: "lock",
  "paint palette": "palette",
  "picture frame": "image",
  "power drill": "drill",
  "price tag": "tag",
  pushpin: "pin",
  "puzzle piece": "puzzle",
  receipt: "receipt-text",
  "recycling bin": "recycle",
  robot: "bot",
  "sea wave": "waves-horizontal",
  "speech bubble": "message-circle",
  "stacked coins": "coins",
  "stock chart": "chart-line",
  stopwatch: "timer",
  storefront: "store",
  suitcase: "luggage",
  "swimming pool": "waves-ladder",
  "t-shirt": "shirt",
  "table lamp": "lamp-desk",
  telephone: "phone",
  television: "tv",
  "toggle switch": "toggle-right",
  train: "train-front",
  tree: "tree-deciduous",
  "water drop": "droplet",
  wheelchair: "person-wheelchair-mobility",
};

type Shape = readonly [tag: string, attributes: Readonly<Record<string, string>>];

type Box = { corner: number; height: number; width: number; x: number; y: number };

const twice = (value: number) => value + value;

function writeEllipse({
  across,
  down,
  x,
  y,
}: {
  across: number;
  down: number;
  x: number;
  y: number;
}) {
  const half = (way: number) => `a${across} ${down} 0 1 0 ${way} 0`;
  return `M${x - across} ${y}${half(twice(across))}${half(-twice(across))}z`;
}

function writeRectangle({ corner, height, width, x, y }: Box) {
  const [across, down] = [width - twice(corner), height - twice(corner)];
  const turn = (toX: number, toY: number) => `a${corner} ${corner} 0 0 1 ${toX} ${toY}`;

  return corner > 0
    ? `M${x + corner} ${y}h${across}${turn(corner, corner)}v${down}${turn(-corner, corner)}h${-across}${turn(-corner, -corner)}v${-down}${turn(corner, -corner)}z`
    : `M${x} ${y}h${width}v${height}h${-width}z`;
}

/** The browser rewrites paths alone, so each other shape becomes one. */
function toPath([tag, given]: Shape): string {
  const read = (name: string, otherwise = 0) => Number(given[name] ?? otherwise);

  switch (tag) {
    case "path":
      return given.d ?? "";
    case "line":
      return `M${read("x1")} ${read("y1")}L${read("x2")} ${read("y2")}`;
    case "circle":
    case "ellipse":
      return writeEllipse({
        across: read("rx", read("r")),
        down: read("ry", read("r")),
        x: read("cx"),
        y: read("cy"),
      });
    case "rect":
      return writeRectangle({
        corner: read("rx", read("ry")),
        height: read("height"),
        width: read("width"),
        x: read("x"),
        y: read("y"),
      });
    case "polygon":
      return `M${given.points ?? ""}z`;
    case "polyline":
      return `M${given.points ?? ""}`;
    default:
      throw new Error(`No path for <${tag}>`);
  }
}

const shapeSchema = z.tuple([z.string(), z.record(z.string(), z.string())]);
const iconSchema = z.object({ __iconData: z.object({ node: z.array(shapeSchema) }) });
const commandSchema = z.object({ type: z.string(), values: z.array(z.number()) });

async function readIcon(name: CoverIcon): Promise<string[]> {
  const file = join(LUCIDE, "../esm/icons", `${NAMES[name] ?? name.replaceAll(" ", "-")}.mjs`);
  const { __iconData: icon } = iconSchema.parse(await import(file));
  return icon.node.map((shape) => toPath(shape));
}

const names = COVER_ICONS.toSorted();
const icons = await Promise.all(names.map((name) => readIcon(name)));
const browser = await firefox.launch();
const page = await browser.newPage();

// Firefox alone has `getPathData` so far, and TypeScript's own list of what a path can do lags behind.
const written: unknown = await page.evaluate(`
  ${JSON.stringify(icons)}.map((shapes) =>
    shapes.flatMap((path) => {
      const element = document.createElementNS("http://www.w3.org/2000/svg", "path");
      element.setAttribute("d", path);
      return element.getPathData({ normalize: true }).map(({ type, values }) => ({ type, values }));
    }),
  )
`);

await browser.close();

const rows = z
  .array(z.array(commandSchema))
  .parse(written)
  .map((commands, index) => {
    const line = commands
      .map(({ type, values }) => type + values.map((value) => Number(value.toFixed(2))).join(" "))
      .join("");

    return `  ${JSON.stringify(names[index])}: "${line}",`;
  });

await writeFile(
  OUT,
  `import { type CoverIcon } from "./cover-icons";

/** Written by \`pnpm design:cover-icons\`. */
export const COVER_ICON_LINES: Record<CoverIcon, string> = {
${rows.join("\n")}
};
`,
);
