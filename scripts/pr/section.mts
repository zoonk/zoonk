import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { chunk } from "../../packages/utils/src/chunk.ts";
import { shellQuote } from "../verify/plan-check.mts";
import { checkPictures } from "./check.mts";
import { compareSides, describeChange } from "./compare.mts";
import { SIDES, SKETCHES, pathWithin, readCapture, readManifest, renderMedia } from "./media.mts";
import { type CheckResult, formatCheck } from "./report.mts";
import { sketchesIn } from "./sketches.mts";

const ATTACHMENTS_PER_COMMAND = 50;

function attachmentFlags(files: string[]): string[] {
  return chunk(files, ATTACHMENTS_PER_COMMAND).map((batch) =>
    batch.map((file) => `--attach ${shellQuote(file)}`).join(" "),
  );
}

/** `gh` swaps a local path for its upload only in a body it's sent, so each next batch re-sends the posted body. */
function attachmentSteps(files: string[]): string[] {
  const [first = "", ...rest] = attachmentFlags(files);

  return [
    `From the repository root, pass the full body with these flags to gh pr create or gh pr edit:\n  ${first}`,
    ...rest.map(
      (flags) =>
        `Then save the posted body over the body file (gh pr view --json body --jq .body > <body file>) and run gh pr edit --body-file <body file> with:\n  ${flags}`,
    ),
  ];
}

/**
 * Writes `media.md` only when every file it links passes the check, and removes an older one
 * otherwise, so the section on disk is always attachable.
 */
export async function writeSection({ out, repository }: { out: string; repository: string }) {
  const [before, after] = await Promise.all(
    SIDES.map(async (side) => readCapture(join(out, side))),
  );

  const sides = { after, before };
  const changes = await compareSides(out, sides);
  const unchanged = new Set(changes.filter(({ change }) => !change.box).map(({ row }) => row));
  const root = relative(repository, out);

  const sketchFolder = join(out, SKETCHES);

  const sketches = new Map(
    sketchesIn(sketchFolder, (await readManifest(sketchFolder)) ?? []).map(
      ([screen, sketch]): [string, string] => [screen, pathWithin(repository, sketch)],
    ),
  );

  const media = renderMedia({ root, sides, sketches, unchanged });
  const path = join(out, "media.md");

  const check: CheckResult = await checkPictures({
    manifests: [...SIDES, SKETCHES]
      .map((side) => join(out, side))
      .filter((folder) => existsSync(folder)),
    pictures: media.attachments.map((file) => resolve(repository, file)),
    repository,
  });

  const written = check.problems.length === 0;

  await (written ? writeFile(path, `${media.markdown}\n`) : rm(path, { force: true }));

  const lines = [
    ...(changes.length > 0
      ? ["What changed in each pair:", ...changes.map((change) => `  ${describeChange(change)}`)]
      : []),
    formatCheck(check, out),
    written
      ? [
          `Before-and-after section: ${relative(repository, path)}${before && after ? "" : " (one side so far)"}`,
          "Rewrite each panel's summary to say what changed there.",
          ...attachmentSteps(media.attachments),
        ].join("\n")
      : "No media.md until the check passes.",
  ];

  return { report: lines.join("\n"), written };
}
