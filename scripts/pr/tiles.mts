/* oxlint-disable no-await-in-loop -- One picture at a time: a full-page shot decodes to tens of megabytes. */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import sharp from "sharp";
import { readJudgedAlignment } from "./alignment-report.mts";
import { type Finding, type Retake, displayPath, isRecorded, pathWithin } from "./media.mts";
import {
  type ScreenSketches,
  collectPictures,
  describeItem,
  isAsked,
  owedReads,
  sketchOf,
} from "./read-pictures.mts";
import { NEW_SCREENS, RESCAN, SCAN, SCAN_ANSWER, squintLines } from "./scan-sheet.mts";
import { type Picture, sheetName, sortPictures, unpaired } from "./tile-pairs.mts";

/** Vision models shrink an image past about 1.15 megapixels or 1568 px on a side. */
const MAX_PIXELS = 1_150_000;
const MAX_SIDE = 1568;

/** Enough for a row cut by one tile's edge to show whole in the next. */
const OVERLAP = 96;

type Tile = { height: number; left: number; top: number; width: number };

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

function tileBoxes({ height, width }: { height: number; width: number }): Tile[] {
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

const VIDEO_EXTENSIONS = new Set([".mov", ".mp4", ".webm"]);

async function cutPicture({ link, picture, sheet }: Place) {
  if (VIDEO_EXTENSIONS.has(extname(picture.path))) {
    return ["Watch it at full size: tiles aren't cut from a video."];
  }

  const image = sharp(picture.path);
  const { height, width } = await image.metadata();
  const tiles = tileBoxes({ height, width });
  const folder = join(sheet, "tiles", sheetName(picture));
  await mkdir(folder, { recursive: true });

  const lines: string[] = [];

  for (const [index, tile] of tiles.entries()) {
    const path = join(folder, `${index + 1}.png`);
    await sharp(picture.path).extract(tile).png().toFile(path);

    lines.push(
      `![Tile ${index + 1} of ${tiles.length}: x ${tile.left}–${tile.left + tile.width}, y ${tile.top}–${tile.top + tile.height}](${link(path)})`,
    );
  }

  return [`${width}×${height} px, ${tiles.length} tiles at original size:`, "", ...lines];
}

function scenarioGroups(pictures: Picture[]): string[] {
  const named = pictures.filter(({ item }) => isRecorded(item) && item.scenario);

  if (named.length === 0) {
    return [
      "No scenario ids are recorded yet: group the wait and notice states by screen yourself.",
    ];
  }

  return [...Map.groupBy(named, ({ item }) => (isRecorded(item) ? item.scenario : ""))].flatMap(
    ([scenario, list]) => [
      `- ${scenario}: ${list.map(({ id, item }) => `${id} (${item.platform})`).join(", ")}`,
    ],
  );
}

type Place = { link: (path: string) => string; picture: Picture; sheet: string };

async function pictureSection({
  heading,
  link,
  picture,
  sheet,
  sketches,
}: Place & { heading: string; sketches: ScreenSketches }): Promise<string[]> {
  const sketch = sketchOf(picture, sketches);

  return [
    `## ${heading}`,
    "",
    describeItem(picture.item),
    "",
    ...(await squintLines({ link, picture, sheet })),
    ...(sketch
      ? [`Sketch, drawn before it was built: ![Sketch of ${picture.id}](${link(sketch)})`, ""]
      : []),
    `Whole screen: ![${picture.id}](${link(picture.path)})`,
    "",
    ...(await cutPicture({ link, picture, sheet })),
    "",
  ];
}

/** The reader's sort of a finding, which a fault still there keeps. */
function marksOf({ before, misleads, rule }: Finding): string {
  return rule === undefined ? "" : ` (rule ${rule}, before ${before}, misleads ${misleads})`;
}

/** A retake's section: the picture, the one read before it and each finding that read left. */
async function fixesSection({
  file,
  link,
  picture,
  retakes,
  sheet,
  sketches,
}: Place & { file: string; retakes: Retake; sketches: ScreenSketches }): Promise<string[]> {
  const asked = retakes.read.findings.filter(isAsked);
  const earlier = resolve(picture.folder, file);
  const { scan } = retakes.read;

  const listed = asked.map(
    (finding) =>
      `- \`${finding.id}\` ${finding.text}${marksOf(finding)}${finding.state === "fixed" ? ", marked fixed" : ""}`,
  );

  return [
    ...(await pictureSection({ heading: `Fixed: ${picture.id}`, link, picture, sheet, sketches })),
    `Read before: ![${picture.id}, read before](${link(earlier)})`,
    "",
    ...(scan ? [`Its scan answer then had "new": ${scan.new}.`, ""] : []),
    ...(asked.length > 0
      ? ["Found on the picture read before:", ...listed]
      : ["Nothing was found on it: say only whether anything got worse."]),
    "",
  ];
}

async function alignmentLines({ folder, root }: { folder: string; root: string }) {
  const report = await readJudgedAlignment(folder);
  const item = `- ${pathWithin(root, folder)} · `;

  if (!report) {
    return [`${item}No alignment.json.`];
  }

  if (report.refused) {
    return [`${item}Alignment report could not be read (${report.refused}).`];
  }

  if (!report.findings) {
    return [`${item}No check results in alignment.json.`];
  }

  return report.findings.length === 0
    ? [`${item}Alignment checks ran and found nothing.`]
    : report.findings.map((finding) => `${item}${finding.level}: ${finding.message}`);
}

const CRAFT =
  "For each picture, look at the whole screen, then every tile at original size, and write down what is off before you look at any numbers: edges that don't line up, uneven gaps, room left empty, text cut off or crowded, two filled buttons on one surface, words someone new to Zoonk wouldn't know. Crop at 3× only for a small doubt, and keep an unmarked copy beside any overlay.";

/** The blind pass over pictures nobody read: the scan, the pictures, numbers, words, then the sort. */
async function blindPart({
  blind,
  folders,
  link,
  phones,
  pictures,
  root,
  sheet,
  sketches,
}: {
  blind: Picture[];
  folders: string[];
  link: (path: string) => string;
  phones: Picture[];
  pictures: Picture[];
  root: string;
  sheet: string;
  sketches: ScreenSketches;
}): Promise<string[]> {
  if (blind.length === 0) {
    return [];
  }

  const sections: string[] = [];

  for (const [index, picture] of blind.entries()) {
    sections.push(
      ...(await pictureSection({
        heading: `${index + 1}. ${picture.id}`,
        link,
        picture,
        sheet,
        sketches,
      })),
    );
  }

  const numbers = await Promise.all(folders.map((folder) => alignmentLines({ folder, root })));
  const scanned = blind.some((picture) => phones.includes(picture));

  return [
    ...(scanned
      ? [
          "Read them as someone who built none of it: the scan first, then the craft pass.",
          "",
          ...SCAN,
          "## Then the craft pass",
          "",
          CRAFT,
        ]
      : [`Read them as someone who built none of it. ${CRAFT}`]),
    "",
    ...sections,
    "## Then the numbers",
    "",
    "Reconcile what you wrote with what the checks measured. Keep what you saw that they missed.",
    "",
    ...numbers.flat(),
    "",
    "## Then the words",
    "",
    "- List every question a page asks together, apart from their answers, and check they read as one set.",
    "- For each wait or notice state, put its words from every platform side by side. The meaning must match; each platform may phrase it its own way.",
    "",
    ...scenarioGroups(blind),
    "",
    "## Then sort each finding",
    "",
    "Only now open the before pictures.",
    "",
    ...(scanned ? [NEW_SCREENS, ""] : []),
    "For each finding, mark whether the before picture shows it too, and whether it stops or misleads a learner: wrong or missing information, an action they can't find or use, text cut so the meaning is lost.",
    "",
    ...sortPictures({ blind, link, pictures }),
    "",
  ];
}

/**
 * Cuts every after picture under `root` that needs a read into original-size tiles and writes
 * `READ.md` beside them. A picture nobody read gets the blind pass, then the sort; a retake gets
 * only the check of its fixes against the picture read before.
 */
export async function writeReadingSheet({ root, sheet }: { root: string; sheet: string }) {
  const { folders, pictures, sketches } = await collectPictures(root);
  const afters = pictures.filter(({ item }) => item.side === "after");

  const { phones, unread } = await owedReads(afters);

  // A retake whose earlier picture was gone gets a whole read.
  const retaken = unread.flatMap((picture) => {
    const retakes = "retakes" in picture.item ? picture.item.retakes : undefined;
    return retakes?.file ? [{ file: retakes.file, picture, retakes }] : [];
  });

  const blind = unread.filter((picture) => !retaken.some((one) => one.picture === picture));

  await Promise.all(
    ["squint", "tiles"].map(async (folder) =>
      rm(join(sheet, folder), { force: true, recursive: true }),
    ),
  );

  const link = (path: string) => relative(sheet, path).replaceAll("\\", "/");
  const fixes: string[] = [];

  for (const { file, picture, retakes } of retaken) {
    fixes.push(...(await fixesSection({ file, link, picture, retakes, sheet, sketches })));
  }

  const rescanned = retaken.some(({ picture }) => phones.includes(picture));
  const asked = retaken.some(({ retakes }) => retakes.read.findings.some(isAsked));

  const markdown = [
    `# Read ${unread.length === 1 ? "this picture" : `these ${unread.length} pictures`}`,
    "",
    ...(await blindPart({ blind, folders, link, phones, pictures, root, sheet, sketches })),
    ...(fixes.length > 0
      ? [
          "## Check the fixes",
          "",
          'Each picture below retakes one that was read. Answer only two things: is each finding listed under it gone from the retake, and is anything else on the screen worse than in the picture read before? Nothing else is a finding here. Answer every listed finding by its id, `--gone <id>` when the retake no longer shows it and `--still <id>` when it does (`<id>@<picture>` for one picture of a finding several share); a fault the fix made is a new finding with "before": false.',
          "",
          ...(rescanned ? [RESCAN, ""] : []),
          ...fixes,
        ]
      : []),
    "## Record the read",
    "",
    "```sh",
    `pnpm pr:media read --by "<who read>" ${phones.length > 0 ? "--scan <scan.json> " : ""}--findings <findings.json> ${asked ? "--gone <id> --gone <id> --still <id> " : ""}${displayPath(root)}`,
    "```",
    "",
    ...(asked ? ["Give each finding its own `--gone` or `--still`: one id per flag.", ""] : []),
    ...(phones.length > 0 ? [SCAN_ANSWER, ""] : []),
    'Each finding is `{ "file": "<a picture as listed above>", "text": "<what is off>", "rule": "<V1 to V3, a craft rule id, or none>", "before": <true or false>, "misleads": <true or false> }` in a JSON array. Leave out `--findings` for a read with none.',
    "",
  ].join("\n");

  await mkdir(sheet, { recursive: true });
  await writeFile(join(sheet, "READ.md"), markdown);

  // A third round: the read this retakes checked a fix and found it didn't hold.
  const third = retaken.filter(({ retakes }) => retakes.read.unfixed).length;

  // A screen the change drew new comes with its sketch, which the reader sees beside it.
  const unsketched = unpaired(phones, pictures)
    .filter((picture) => !sketchOf(picture, sketches))
    .map(({ id }) => id);

  return { count: unread.length, path: join(sheet, "READ.md"), third, unsketched };
}
