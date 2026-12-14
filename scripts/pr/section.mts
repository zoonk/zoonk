import { readFile, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { z } from "zod";
import { chunk } from "../../packages/utils/src/chunk.ts";
import { type AlignmentFinding } from "../verify/alignment-capture.mts";
import { type Summary, alignmentLines, summaryLine } from "../verify/alignment-summary.mts";
import { shellQuote } from "../verify/plan-check.mts";
import { type PairChange, compareSides, describeChange } from "./compare.mts";
import { type PairPictures, writePairPictures } from "./focus.mts";
import { SIDES, readShots, renderMedia } from "./media.mts";
import { commitIncludes } from "./prove-shell.mts";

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

/** What `pnpm pr:prove` proved with a test, kept in `<out>/proof/summary.json` for every later write. */
const proofSummary = z.object({
  base: z.string(),
  /** How the PR names the base, such as `main`; the commit follows it. */
  baseLabel: z.string(),
  detail: z.array(z.string()),
  file: z.string(),
  head: z.string(),
  line: z.number(),
  source: z.string(),
  title: z.string(),
});

export type ProofSummary = z.infer<typeof proofSummary>;

export const PROOF_SUMMARY = "proof/summary.json";

/** `verify:pages`' comparison of this branch's pages with the base's, from `pnpm pr:prove --measure`. */
const pagesComparison = z.object({ head: z.string(), markdown: z.string() });

export type PagesComparison = z.infer<typeof pagesComparison>;

export const PAGES_COMPARISON = "proof/pages.json";

/** The verdict `pnpm pr:capture` stored beside the after pictures, as far as this reads it. */
const afterAlignment = z.object({
  findings: z.array(z.custom<AlignmentFinding>()),
  summary: z.custom<Summary>(),
});

async function readSaved<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
): Promise<z.infer<Schema> | undefined> {
  const text = await readFile(path, "utf8").catch(() => "");

  try {
    return schema.parse(JSON.parse(text));
  } catch {
    return undefined;
  }
}

const shortSha = (sha: string) => `\`${sha.slice(0, 10)}\``;

function proofMarkdown(proof: ProofSummary): string {
  return [
    `<!-- pr:prove base=${proof.base} head=${proof.head} -->`,
    `**Fails on ${proof.baseLabel} (${shortSha(proof.base)}), passes here (${shortSha(proof.head)}):** \`${proof.file}\` › ${proof.title}`,
    "",
    "```text",
    `${proof.line}: ${proof.source}`,
    "",
    ...proof.detail,
    "```",
  ].join("\n");
}

async function alignmentReport(out: string): Promise<string[]> {
  const report = await readSaved(join(out, "after", "alignment.json"), afterAlignment);

  if (!report) {
    return [];
  }

  const failing = alignmentLines(report.findings.filter(({ level }) => level === "fail"));
  return ["Alignment of the after pictures:", ...failing, summaryLine(report.summary)];
}

/**
 * A verdict or a measurement holds while this branch has the commit it ran on, so a later fix or
 * merge doesn't owe a rerun; one from another branch's commit says nothing about this one.
 */
async function readProven({ out, repository }: { out: string; repository: string }) {
  const [proof, pages] = await Promise.all([
    readSaved(join(out, PROOF_SUMMARY), proofSummary),
    readSaved(join(out, PAGES_COMPARISON), pagesComparison),
  ]);

  const held = async (head?: string) =>
    head !== undefined && commitIncludes({ ancestor: head, commit: "HEAD", repository });

  const [proofHeld, pagesHeld] = await Promise.all([held(proof?.head), held(pages?.head)]);
  return { pages: pagesHeld ? pages : undefined, proof: proofHeld ? proof : undefined };
}

const CHANGES = "changes";

/** For each pair that changed in a few places, its sheet and outlined shots under `<out>/changes`, by row. */
async function writeChangePictures({ changes, out }: { changes: PairChange[]; out: string }) {
  await rm(join(out, CHANGES), { force: true, recursive: true });
  const pictures = new Map<string, PairPictures>();

  for (const { after, before, change, row, scale, stem } of changes) {
    // oxlint-disable-next-line no-await-in-loop -- Each pair decodes two full shots, one pair at a time.
    const made = await writePairPictures({
      after,
      before,
      out: join(out, CHANGES),
      places: change.places,
      scale,
      stem,
    });

    if (made) {
      const inside = (file: string) => relative(out, file).replaceAll("\\", "/");

      pictures.set(row, {
        after: inside(made.after),
        before: inside(made.before),
        focus: inside(made.focus),
      });
    }
  }

  return pictures;
}

/** Writes `media.md` from what `tmp/pr-media` holds: the proof, the measurement and the pictures. */
export async function writeSection({ out, repository }: { out: string; repository: string }) {
  const [before = [], after = []] = await Promise.all(
    SIDES.map(async (side) => readShots(join(out, side))),
  );

  const { pages, proof } = await readProven({ out, repository });

  const sides = { after, before };
  const changes = await compareSides(out, sides);
  const unchanged = new Set(changes.filter(({ change }) => !change.box).map(({ row }) => row));
  const pictures = await writeChangePictures({ changes, out });
  const media = renderMedia({ pictures, root: relative(repository, out), sides, unchanged });
  const path = join(out, "media.md");

  const markdown = [
    proof && proofMarkdown(proof),
    pages && `Measured on ${shortSha(pages.head)}.\n\n${pages.markdown}`,
    media.attachments.length > 0 && media.markdown,
  ]
    .filter(Boolean)
    .join("\n\n");

  await (markdown.length > 0 ? writeFile(path, `${markdown}\n`) : rm(path, { force: true }));

  const lines = [
    ...(changes.length > 0
      ? ["What changed in each pair:", ...changes.map((change) => `  ${describeChange(change)}`)]
      : []),
    ...(await alignmentReport(out)),
    ...(markdown.length > 0
      ? [
          `Proof section: ${relative(repository, path)}${media.attachments.length === 0 || (before.length > 0 && after.length > 0) ? "" : " (one side so far)"}`,
          proof || pages
            ? "Write the line that shows the difference above it, in the learner's words, and paste it under ## Proof."
            : "",
          media.attachments.length > 0
            ? `Look at each sheet in ${relative(repository, join(out, CHANGES))}: every place it shows should be part of the change. Rewrite each panel's summary to say what changed there.`
            : "",
          ...(media.attachments.length > 0 ? attachmentSteps(media.attachments) : []),
        ]
      : []),
  ].filter(Boolean);

  return lines.join("\n");
}
