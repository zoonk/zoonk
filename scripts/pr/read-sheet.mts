/* oxlint-disable no-await-in-loop, no-console -- One picture at a time: a full-page shot decodes to tens of megabytes. This CLI prints where the sheet went. */
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { writeSquint } from "../design/squint.mts";
import { alignmentLines, summaryLine } from "../verify/alignment-summary.mts";
import { readCaptures } from "../verify/alignment-validate.mts";
import { evaluateFile } from "../verify/alignment.mts";
import { VIDEO_EXTENSIONS, displayPath, fileName } from "./media.mts";

const repository = resolve(import.meta.dirname, "../..");

const USAGE = `Usage: pnpm pr:read-sheet [<after picture or folder>...] [--out <dir>]

Writes <out>/READ.md (tmp/pr-media/read by default), the sheet an agent that built none of the
screens reads the after pictures from: each picture whole, as a squint copy for the scan, and cut
into original-size tiles, then the alignment numbers measured beside them, then its before picture
to sort each finding against. A before is the same path with an "after" folder or ".after." name
part read as "before". Folders are searched for pictures, leaving out before pictures;
tmp/pr-media/after by default. To check a retake, pass only the retaken pictures.`;

/** Vision models shrink an image past about 1.15 megapixels or 1568 px on a side. */
const MAX_PIXELS = 1_150_000;
const MAX_SIDE = 1568;

/** Enough for a row cut by one tile's edge to show whole in the next. */
const OVERLAP = 96;

const SHOW_FIRST = ".agents/skills/zoonk-design/references/show-first.md";
const WORDS = ".agents/skills/zoonk-design/references/words.md";

type Span = { size: number; start: number };

function spans(length: number, max: number): Span[] {
  if (length <= max) {
    return [{ size: length, start: 0 }];
  }

  const count = 1 + Math.ceil((length - max) / (max - OVERLAP));

  return Array.from({ length: count }, (_, index) => ({
    size: max,
    start: Math.round((index * (length - max)) / (count - 1)),
  }));
}

function tileBoxes({ height, width }: { height: number; width: number }) {
  const columns = spans(width, MAX_SIDE);
  const tileWidth = columns[0]?.size ?? width;
  const rows = spans(height, Math.min(MAX_SIDE, Math.floor(MAX_PIXELS / tileWidth)));

  return rows.flatMap((row) =>
    columns.map((column) => ({
      height: row.size,
      left: column.start,
      top: row.start,
      width: column.size,
    })),
  );
}

const PICTURE_EXTENSIONS = new Set([".png", ...VIDEO_EXTENSIONS]);

function isBefore(path: string): boolean {
  return path.split(sep).includes("before") || basename(path).includes(".before.");
}

/** The before picture taken the same way, when there is one. */
function beforeOf(after: string): string | undefined {
  const parts = after.split(sep);
  const folder = parts.lastIndexOf("after");
  const name = basename(after);

  const candidates = [
    folder === -1 ? undefined : parts.with(folder, "before").join(sep),
    name.includes(".after.")
      ? join(dirname(after), name.replace(".after.", ".before."))
      : undefined,
  ];

  return candidates.find((path) => path !== undefined && existsSync(path));
}

async function isFolder(path: string): Promise<boolean> {
  const status = await stat(path);
  return status.isDirectory();
}

async function picturesIn(path: string, sheet: string): Promise<string[]> {
  if (!(await isFolder(path))) {
    return [path];
  }

  const entries = await readdir(path, { recursive: true });

  return entries
    .map((entry) => join(path, entry))
    .filter(
      (file) =>
        PICTURE_EXTENSIONS.has(extname(file)) &&
        !file.startsWith(`${sheet}${sep}`) &&
        !file.includes(`.partial${sep}`) &&
        !isBefore(relative(path, file)),
    )
    .toSorted((left, right) => left.localeCompare(right));
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Every capture JSON under the folders the pictures came from, judged as `verify:alignment` judges it. */
async function alignmentNumbers(folders: string[]): Promise<string[]> {
  const lines: string[] = [];

  for (const folder of folders) {
    const entries = await readdir(folder, { recursive: true });
    const files = entries.filter((entry) => entry.endsWith(".json"));

    for (const file of files) {
      const path = join(folder, file);
      const text = await readFile(path, "utf8");
      const read = readCaptures(parseJson(text));

      if (read.kind === "captures" && read.file.captures.length > 0) {
        const { findings, summary } = evaluateFile(read.file);

        lines.push(`- ${displayPath(path)}`, ...alignmentLines(findings), summaryLine(summary), "");
      }
    }
  }

  return lines.length > 0 ? lines : ["No alignment captures beside these pictures.", ""];
}

/** `name` is the picture's own folder name in the sheet, unique among the pictures read. */
type Place = { link: (path: string) => string; name: string; path: string; sheet: string };

async function pictureLines({ link, name, path, sheet }: Place): Promise<string[]> {
  const id = displayPath(path);

  if (VIDEO_EXTENSIONS.has(extname(path))) {
    return [`## ${id}`, "", `![${id}](${link(path)})`, "", "Watch it at full size.", ""];
  }

  const squint = join(sheet, "squint", `${name}.png`);
  await writeSquint(path, squint);

  const { height, width } = await sharp(path).metadata();
  const tiles = tileBoxes({ height, width });
  await mkdir(join(sheet, "tiles", name), { recursive: true });

  const tileLines: string[] = [];

  for (const [index, tile] of tiles.entries()) {
    const file = join(sheet, "tiles", name, `${index + 1}.png`);
    await sharp(path).extract(tile).png().toFile(file);

    tileLines.push(
      `![Tile ${index + 1} of ${tiles.length}: x ${tile.left}–${tile.left + tile.width}, y ${tile.top}–${tile.top + tile.height}](${link(file)})`,
    );
  }

  return [
    `## ${id}`,
    "",
    `Squint copy: ![${id}, squinted](${link(squint)})`,
    "",
    `Whole screen: ![${id}](${link(path)})`,
    "",
    `${width}×${height} px, ${tiles.length} tiles at original size:`,
    "",
    ...tileLines,
    "",
  ];
}

function sortLines(pictures: string[], link: (path: string) => string): string[] {
  return pictures.map((path) => {
    const before = beforeOf(path);
    const id = displayPath(path);

    return before
      ? `- ${id}: [before](${link(before)})`
      : `- ${id}: no before taken the same way, so it may be a screen the change drew new`;
  });
}

async function writeReadingSheet({ inputs, sheet }: { inputs: string[]; sheet: string }) {
  const found = await Promise.all(inputs.map(async (path) => picturesIn(path, sheet)));
  const pictures = [...new Set(found.flat())];

  if (pictures.length === 0) {
    throw new Error(`No after pictures in ${inputs.map((path) => displayPath(path)).join(", ")}.`);
  }

  await Promise.all(
    ["squint", "tiles"].map(async (folder) =>
      rm(join(sheet, folder), { force: true, recursive: true }),
    ),
  );

  await mkdir(join(sheet, "squint"), { recursive: true });
  const link = (path: string) => relative(sheet, path).replaceAll("\\", "/");
  const sections: string[] = [];

  for (const [index, path] of pictures.entries()) {
    const name = `${index + 1}-${fileName(basename(path, extname(path)))}`;
    sections.push(...(await pictureLines({ link, name, path, sheet })));
  }

  const roots = await Promise.all(
    inputs.map(async (path) => ((await isFolder(path)) ? path : dirname(path))),
  );

  const folders = [...new Set(roots)];

  const markdown = [
    `# Read ${pictures.length === 1 ? "this picture" : `these ${pictures.length} pictures`}`,
    "",
    "Read them as someone who built none of it.",
    "",
    "## First, the scan",
    "",
    `A learner scans a screen before reading it, and a scan takes in shapes, never sentences. Read \`${SHOW_FIRST}\` (the scan and its rules V1 to V3), then open each phone picture's squint copy before the picture and answer, before any other question:`,
    "",
    "1. **What the eye lands on** first, second and third, named as shapes: a big number, a bar, a row of marks, a button, a block of gray lines. The title alone over lines of one weight, two things competing, or nothing drawn at all is a V1 finding.",
    "2. **Each free line** between the title and the main action, by its words: a sentence, a facts line, a caption, a caveat, a counter or a text link that is no label on a mark, a number, a row or a control. A sentence or a facts line under a row's title or under a number is one. Two or more are a V3 finding.",
    "3. **Each fact that is only written:** a count, a position, a duration, a state or a kind with no mark, number or meter to carry it, a fact both drawn and written, or one written beside the control whose label says it. Each is a V2 finding, and it names the carrier that would have worked.",
    "",
    "What the learner came to read or answer (a lesson's text, a question and its options, a passage, a chat's messages, a marketing page's copy) is content: no free line, and no V2 or V3 finding. A sheet, a dialog or a menu open over a page is the screen. A finding needs the picture to show it: a doubt is none. Where the brief gives a screen's sketch, the builder drew it before building: what the built screen added to it or lost from it is a finding.",
    "",
    "## Then, is this a screen a learner gets?",
    "",
    "The PR shows each picture as what ships, so check the whole frame, unchanged parts and a video's opening frame included: could a learner reach exactly this on the route it names, with these panes and these actions together? Two screens side by side that never share a window, an action shown twice, or a layout only a preview or a test harness puts together is a finding, even when the before shows it too and the change itself is right: the pair is retaken from the real route or dropped. Offline or seeded data in the real screen is fine.",
    "",
    "## Then the craft pass",
    "",
    "For each picture, look at the whole screen, then every tile at original size, and write down what is off before you look at any numbers: edges that don't line up, uneven gaps, room left empty, text cut off or crowded, two filled buttons on one surface, words someone new to Zoonk wouldn't know. Crop at 3× only for a small doubt, and keep an unmarked copy beside any overlay.",
    "",
    ...sections,
    "## Then the numbers",
    "",
    "Reconcile what you wrote with what the alignment checks measured. Keep what you saw that they missed.",
    "",
    ...(await alignmentNumbers(folders)),
    "## Then the words",
    "",
    "- List every question a page asks together, apart from their answers, and check they read as one set.",
    "- For each wait or notice state, put its words from every platform side by side. The meaning must match; each platform may phrase it its own way.",
    "",
    "## Then sort each finding",
    "",
    "Only now open the before pictures. For each finding, say whether the before picture shows it too, and whether it stops or misleads a learner: wrong or missing information, an action they can't find or use, text cut so the meaning is lost. A mark or a number with no word beside it isn't missing information: a learner taps it, and a still can't show that. On a screen the change drew new, no finding is the before's.",
    "",
    ...sortLines(pictures, link),
    "",
    `Then list every word the change added to the interface: a name beside a mark, a noun or a unit on a number, a label made longer, a line under a title or a row. Content, a value that differs between the two learners and what only moved into view aren't added words. For each, say what a learner would do wrong without it. A sentence that reassures them, answers a worry or says what they can do later prevents nothing, however likely the worry sounds. "Nothing" makes it a finding, and its fix is to take the word off the screen (\`${WORDS}\`).`,
    "",
    "## Report",
    "",
    "For each phone picture, your scan answer: what the eye lands on first, second and third, and each free line's words. Then any picture no learner would get, and why. Then each finding: the picture, what is off, the rule it breaks (V1 to V3, a craft rule, or none), whether the before shows it, and whether it misleads a learner. Then the words the change added, each with your answer. A retake you were asked to check: say whether each earlier finding is gone, and whether anything else got worse.",
    "",
  ].join("\n");

  await writeFile(join(sheet, "READ.md"), markdown);
  return { count: pictures.length, path: join(sheet, "READ.md") };
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { default: false, short: "h", type: "boolean" },
      out: { default: join(repository, "tmp/pr-media/read"), type: "string" },
    },
  });

  if (values.help) {
    console.log(USAGE);
  } else {
    const inputs = (
      positionals.length > 0 ? positionals : [join(repository, "tmp/pr-media/after")]
    ).map((path) => resolve(path));

    const { count, path } = await writeReadingSheet({ inputs, sheet: resolve(values.out) });
    console.log(`${count} pictures to read: ${displayPath(path)}`);
  }
}
