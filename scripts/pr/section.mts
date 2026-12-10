import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { z } from "zod";
import { chunk } from "../../packages/utils/src/chunk.ts";
import { shellQuote } from "../verify/plan-check.mts";
import { checkPictures } from "./check.mts";
import { compareSides, describeChange } from "./compare.mts";
import { SIDES, SKETCHES, readCapture, renderMedia } from "./media.mts";
import { commitIncludes } from "./provenance.mts";
import { type CheckResult, formatCheck } from "./report.mts";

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

/**
 * A verdict or a measurement holds while this branch still has the commit it ran on: a later fix
 * or merge doesn't owe a rerun. One from a commit the branch doesn't hold says nothing about it.
 */
async function readProven({ out, repository }: { out: string; repository: string }) {
  const [proof, pages] = await Promise.all([
    readSaved(join(out, PROOF_SUMMARY), proofSummary),
    readSaved(join(out, PAGES_COMPARISON), pagesComparison),
  ]);

  const held = async (head?: string) =>
    head !== undefined && commitIncludes({ ancestor: head, commit: "HEAD", repository });

  const [proofHeld, pagesHeld] = await Promise.all([held(proof?.head), held(pages?.head)]);
  const freshProof = proofHeld ? proof : undefined;
  const freshPages = pagesHeld ? pages : undefined;

  const stale = [
    proof &&
      !freshProof &&
      "The test's proof ran on a commit this branch doesn't hold: run pnpm pr:prove --test again.",
    pages &&
      !freshPages &&
      "The pages were measured on a commit this branch doesn't hold: run pnpm pr:prove --measure again.",
  ].filter(Boolean);

  return { freshPages, freshProof, stale };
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
  const media = renderMedia({ root, sides, unchanged });
  const path = join(out, "media.md");

  const { freshPages, freshProof, stale } = await readProven({ out, repository });

  const markdown = [
    freshProof && proofMarkdown(freshProof),
    freshPages && `Measured on ${shortSha(freshPages.head)}.\n\n${freshPages.markdown}`,
    media.attachments.length > 0 && media.markdown,
  ]
    .filter(Boolean)
    .join("\n\n");

  const check: CheckResult = await checkPictures({
    manifests: [...SIDES, SKETCHES]
      .map((side) => join(out, side))
      .filter((folder) => existsSync(folder)),
    pictures: media.attachments.map((file) => resolve(repository, file)),
    repository,
  });

  const written = check.problems.length === 0 && markdown.length > 0;

  await (written ? writeFile(path, `${markdown}\n`) : rm(path, { force: true }));

  const lines = [
    ...stale,
    ...(changes.length > 0
      ? ["What changed in each pair:", ...changes.map((change) => `  ${describeChange(change)}`)]
      : []),
    formatCheck(check, out),
    written
      ? [
          `Proof section: ${relative(repository, path)}${media.attachments.length === 0 || (before && after) ? "" : " (one side so far)"}`,
          freshProof || freshPages
            ? "Write the line that shows the difference above it, in the learner's words, and paste it under ## Proof."
            : "",
          media.attachments.length > 0
            ? "Rewrite each panel's summary to say what changed there."
            : "",
          ...(media.attachments.length > 0 ? attachmentSteps(media.attachments) : []),
        ]
          .filter(Boolean)
          .join("\n")
      : "No media.md until the check passes.",
  ];

  return { report: lines.join("\n"), written };
}
