/* oxlint-disable no-console -- A one-off CLI that reports each picture it draws. */
/**
 * Draws the example mind maps the public Mind maps page shows, once, through the same drawing and
 * word check production uses, from the fixed outlines in Main (never a learner's map). A picture
 * with any wrong or missing word is drawn again with the problems as corrections and kept only
 * when it passes with fewer, as production does; a map whose pictures never pass is left out, and
 * that language's page shows the outline instead.
 *
 * pnpm --filter evals exec tsx --conditions=react-server --env-file-if-exists=.env \
 *   --import ../../scripts/dev/register-core-imports.mts scripts/draw-marketing-mind-maps.ts [locale | locale-id ...]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { finishMindMapPicture } from "@zoonk/core/mind-maps/mind-map-picture";

const MAIN = path.resolve(process.cwd(), "../main");
const OUTLINES = path.join(MAIN, "src/lib/public/examples/mind-maps/outlines.json");
const PICTURES = path.join(MAIN, "src/lib/public/examples/mind-maps/pictures.json");
const PUBLIC_FOLDER = "marketing/mind-maps";
const SIDE = 1024;
const VERSION_LENGTH = 8;
const TRIES = 2;
const AT_ONCE = 5;

type Outlines = Record<string, Record<string, MindMapStructure>>;
/** `version` is the file's content hash: Main asks the image optimizer for the picture by it. */
type Picture = { height: number; url: string; version: string; width: number } | null;
type Pictures = Record<string, Record<string, Picture>>;

async function draw({
  id,
  locale,
  structure,
}: {
  id: string;
  locale: string;
  structure: MindMapStructure;
}) {
  let corrections: string[] = [];
  let picture: Picture = null;
  let fewest = Number.POSITIVE_INFINITY;

  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    // oxlint-disable-next-line no-await-in-loop -- The next drawing needs this one's problems.
    const { data } = await generateMindMapImage({ corrections, language: locale, structure });
    // oxlint-disable-next-line no-await-in-loop -- As above.
    const { data: verdict } = await checkMindMapImage({
      image: { data: data.image, mediaType: data.mediaType },
      language: locale,
      structure,
    });

    const mistakes = verdict.unknown.length + verdict.missing.length;

    if (verdict.passed && mistakes < fewest) {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      const finished = await finishMindMapPicture(data.image);
      const name = `${locale}-${id}.webp`;
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await writeFile(path.join(MAIN, "public", PUBLIC_FOLDER, name), finished);

      picture = {
        height: SIDE,
        url: `/${PUBLIC_FOLDER}/${name}`,
        version: createHash("sha256").update(finished).digest("hex").slice(0, VERSION_LENGTH),
        width: SIDE,
      };

      fewest = mistakes;
    }

    if (verdict.problems.length === 0) {
      console.log(`${locale} ${id}: every word right on try ${attempt}`);
      return picture;
    }

    console.log(`${locale} ${id}: try ${attempt} found ${verdict.problems.join("; ")}`);
    corrections = verdict.problems;
  }

  return picture;
}

async function main() {
  const outlines = JSON.parse(await readFile(OUTLINES, "utf8")) as Outlines;
  const pictures = JSON.parse(await readFile(PICTURES, "utf8").catch(() => "{}")) as Pictures;
  const only = process.argv.slice(2);

  const jobs = Object.entries(outlines)
    .flatMap(([locale, maps]) =>
      Object.entries(maps).map(([id, structure]) => ({ id, locale, structure })),
    )
    .filter(
      ({ id, locale }) =>
        only.length === 0 || only.includes(locale) || only.includes(`${locale}-${id}`),
    );

  const queue = [...jobs];

  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        // oxlint-disable-next-line no-await-in-loop -- A fixed number of drawings at once.
        const picture = await draw(job);
        pictures[job.locale] = { ...pictures[job.locale], [job.id]: picture };
      }
    }),
  );

  const sorted = Object.fromEntries(
    Object.entries(pictures)
      .toSorted(([a], [b]) => a.localeCompare(b))
      .map(([locale, maps]) => [
        locale,
        Object.fromEntries(Object.entries(maps).toSorted(([a], [b]) => a.localeCompare(b))),
      ]),
  );

  await writeFile(PICTURES, `${JSON.stringify(sorted, null, 2)}\n`);
  execFileSync("pnpm", ["exec", "oxfmt", PICTURES], { stdio: "inherit" });
}

await main();
