import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { publicTextProblem } from "../agents/public-text.mts";
import { type FileFacts, blogPreviewProblem, readFileFacts } from "./blog-preview.mts";
import { marketingPagesProblem } from "./marketing-pages.mts";
import { type PictureRead, pictureReadNote, readPictureRead } from "./picture-read-note.mts";
import { type PrFacts, readPrFacts, repositoryOf } from "./pr-facts.mts";
import { gh } from "./pr-query.mts";
import { type ReviewGrowth, readReviewGrowth } from "./review-growth.mts";
import { titleProblem } from "./title.mts";
// oxlint-disable-next-line import/consistent-type-specifier-style -- `mdast` is types only: Node's type stripping keeps an import of inline type specifiers, which then fails to load.
import type { Nodes } from "mdast";

type PrProgress = { failed: string[]; problems: string[]; running: string[] };

const SHOWN_NAMES = 8;
const NAME_LENGTH = 80;
const REVIEWER_START_SECONDS = 300;
const GROWTH_FLOOR_LINES = 200;

function text(node: Nodes): string {
  if ("value" in node) {
    return node.value;
  }

  return "children" in node ? node.children.map((child) => text(child)).join("") : "";
}

const PROSE_WORDS = 400;

/**
 * Whether a PR body opens with a filled `## Problem` section: its first heading is "Problem" and
 * something besides `Fixes #<n>` lines follows it before the next heading (zoonk-commit, "The PR
 * description").
 */
export function opensWithProblem(body: string): boolean {
  const nodes = fromMarkdown(body, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  }).children;

  const first = nodes.findIndex((node) => node.type === "heading");
  const heading = nodes[first];

  if (heading?.type !== "heading" || text(heading).trim().toLowerCase() !== "problem") {
    return false;
  }

  const next = nodes.findIndex(
    (node, index) => index > first && node.type === "heading" && node.depth <= heading.depth,
  );

  const section = nodes.slice(first + 1, next === -1 ? undefined : next);

  return section.some(
    (node) =>
      node.type !== "html" &&
      !/^(?:(?:fixes|closes|resolves)\s+#\d+\s*)*$/iu.test(text(node).trim()),
  );
}

const WAITS_FOR_RELEASE =
  /\b(?:after|once)\s+(?:(?:this|the|its)\s+)?(?:release|deploy)(?:s|ed)?\b|\bonce\s+(?:it(?:'|’)s\s+|this\s+is\s+)?(?:released|deployed|in production)\b/iu;

const NAMES_TRIGGER = /scheduled-task:[\w-]+|standing trigger|no trigger:/iu;

function prose(node: Nodes, skipVisuals = false): string {
  const visual = skipVisuals && (node.type === "table" || node.type === "image");

  if (node.type === "code" || node.type === "inlineCode" || node.type === "html" || visual) {
    return "";
  }

  if ("value" in node) {
    return node.value;
  }

  return "children" in node
    ? node.children.map((child) => prose(child, skipVisuals)).join(" ")
    : "";
}

/**
 * How many words a PR body's prose runs, leaving out what a reviewer looks at rather than reads:
 * pictures, tables, code and HTML such as a panel's summary.
 */
export function proseWords(body: string): number {
  const tree = fromMarkdown(body, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  return prose(tree, true).split(/\s+/u).filter(Boolean).length;
}

/**
 * Whether a PR body that describes work waiting for a release also names what starts it: the
 * one-shot scheduled task, a standing trigger, or "No trigger:" with why (zoonk-pull-request,
 * "Work that waits for a release"). Code doesn't describe waiting work, so a quoted schema mark
 * doesn't count, but a trigger named in code, such as a task id in backticks, does.
 */
export function namesReleaseTrigger(body: string): boolean {
  const tree = fromMarkdown(body, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });

  return !WAITS_FOR_RELEASE.test(prose(tree)) || NAMES_TRIGGER.test(text(tree));
}

/** What still runs on the PR's head commit: its checks, its workflows and its AI reviewers. */
export function runningWork(facts: PrFacts): string[] {
  const runningWorkflows = facts.runs
    .filter((run) => run.status !== "completed")
    .map((run) => run.name);

  const reported = new Set(facts.checks.map((check) => check.name));
  const runningChecks = facts.checks.filter((check) => check.outcome === "running");
  const workflowsWithRunningChecks = new Set(runningChecks.map((check) => check.workflow));

  return [
    ...facts.requiredChecks
      .filter((name) => !reported.has(name))
      .map((name) => `${name} (required, not reported yet)`),
    ...(facts.checks.length === 0 && runningWorkflows.length === 0
      ? ["CI (nothing has reported on this commit yet)"]
      : []),
    ...facts.reviewersWorking.map((reviewer) => `${reviewer} review`),
    ...(!facts.isDraft && facts.secondsSinceReviewRequested < REVIEWER_START_SECONDS
      ? facts.reviewersNotStarted.map((reviewer) => `${reviewer} review (not started yet)`)
      : []),
    ...runningChecks.map((check) => check.name),
    ...runningWorkflows
      .filter((name) => !workflowsWithRunningChecks.has(name))
      .map((name) => `workflow "${name}"`),
  ];
}

function prProgress(facts: FileFacts & PrFacts): PrProgress {
  const failed = facts.checks
    .filter((check) => check.outcome === "failed")
    .map((check) => check.name);

  const title = titleProblem(facts.title);
  const disclosure = publicTextProblem(facts.title) ?? publicTextProblem(facts.body);
  const words = proseWords(facts.body);
  const blogPreview = blogPreviewProblem(facts);
  const marketingPages = marketingPagesProblem(facts);

  const problems = [
    ...(facts.open ? [] : ["it is not open"]),
    ...(title === null ? [] : [title.replace(/^The /u, "the ").replace(/\.$/u, "")]),
    ...(disclosure ? [`check the public title and body. ${disclosure}`] : []),
    ...(facts.isDraft ? ["it is still a draft"] : []),
    ...(facts.conflicts
      ? [
          "it conflicts with its base branch. Merge the base in, run focused checks for the conflicting files, and push for CI",
        ]
      : []),
    ...(opensWithProblem(facts.body)
      ? []
      : [
          'its body doesn\'t open with a filled "## Problem" section: the learner who hits it and what went wrong for them, in a sentence or two (zoonk-commit, references/pr-description.md)',
        ]),
    ...(words > PROSE_WORDS
      ? [
          `its body's prose runs ${words} words, over the ${PROSE_WORDS} a reviewer reads in a minute (pictures, tables and code don't count). Cut what the diff or the pictures already show, the story of how it was made and calls nobody would overrule (zoonk-commit, references/pr-description.md)`,
        ]
      : []),
    ...(namesReleaseTrigger(facts.body)
      ? []
      : [
          'its body describes work that waits for a release but names no trigger for it: create the one-shot Production Release webhook task now and put its `scheduled-task:` id in an "## After release" section, or name the standing trigger that runs it (zoonk-pull-request, references/after-release.md). Never a task that polls on a timer, and never a step left for the owner to remember',
        ]),
    ...(blogPreview === null ? [] : [blogPreview]),
    ...(marketingPages === null ? [] : [marketingPages]),
    ...(facts.unresolvedThreads > 0
      ? [`${facts.unresolvedThreads} review thread(s) are unresolved`]
      : []),
  ];

  return { failed, problems, running: runningWork(facts) };
}

/**
 * Fixes made once review starts are small when each finding is weighed, so a branch half again as
 * big as the one reviewers were shown is usually chasing their edge cases. It informs and never
 * holds the PR, since a fix the owner asked for can be big.
 */
export function reviewGrowthNote(growth: ReviewGrowth | null): string | null {
  const grown = growth === null ? 0 : growth.now - growth.atReady;

  if (growth === null || grown < GROWTH_FLOOR_LINES || grown * 2 < growth.atReady) {
    return null;
  }

  return `Since it was marked ready, the branch grew from ${growth.atReady} to ${growth.now} changed lines (generated files left out). Review fixes that grow a branch this much usually chase edge cases the request didn't need: weigh each finding again (zoonk-code-review, "Weigh a finding"), cut what the request doesn't need, and say in your handoff what grew and why it stays.`;
}

export function summarize(names: string[]): string {
  const shown = names
    .slice(0, SHOWN_NAMES)
    .map((name) => name.replaceAll(/\p{Cc}/gu, " ").slice(0, NAME_LENGTH))
    .join(", ");

  return names.length > SHOWN_NAMES ? `${shown} and ${names.length - SHOWN_NAMES} more` : shown;
}

function report({
  facts,
  growth,
  pictures,
}: {
  facts: FileFacts & PrFacts;
  growth: ReviewGrowth | null;
  pictures: PictureRead | null;
}): { lines: string[]; settled: boolean } {
  const { failed, problems, running } = prProgress(facts);
  const head = facts.headSha.slice(0, 10);
  const settled = failed.length === 0 && problems.length === 0 && running.length === 0;

  const notes = [pictureReadNote(pictures), reviewGrowthNote(growth)].filter(
    (note) => note !== null,
  );

  if (settled) {
    return {
      lines: [
        `PR #${facts.number} is settled on ${head}: every check finished without a failure, no AI reviewer is still working and every review thread is resolved. Answer any review left as a plain PR comment and unwatch it. Settled says nothing about whether the change is the right one, and merging is the user's call.`,
        ...notes,
      ],
      settled,
    };
  }

  return {
    lines: [
      `PR #${facts.number} isn't settled on ${head}.`,
      ...(running.length > 0 ? [`Still running: ${summarize(running)}.`] : []),
      ...(failed.length > 0 ? [`Failed: ${failed.join(", ")}.`] : []),
      ...problems.map((problem) => `Also, ${problem}.`),
      ...notes,
      ...(running.length > 0
        ? [
            `Keep the PR watched (T3 Code's \`watch_pull_request\` with \`{ "url": "${facts.url}", "until": "checks" }\`) and end your turn; run this again on the next wake.`,
          ]
        : []),
    ],
    settled,
  };
}

/** The growth note is advice, so a failed read leaves it out instead of the PR's status. */
async function readGrowth(facts: PrFacts, repository: string): Promise<ReviewGrowth | null> {
  try {
    return facts.isDraft ? null : await readReviewGrowth({ ...facts, gh, repository });
  } catch {
    return null;
  }
}

/** Advice too, so a failed read leaves it out. */
async function readPictures(facts: PrFacts): Promise<PictureRead | null> {
  try {
    return await readPictureRead(facts);
  } catch {
    return null;
  }
}

if (import.meta.main) {
  const facts = await readPrFacts(process.argv[2]);
  const repository = repositoryOf(facts.url);

  const [files, growth, pictures] = await Promise.all([
    readFileFacts({ ...facts, gh, repository }),
    readGrowth(facts, repository),
    readPictures(facts),
  ]);

  const { lines, settled } = report({ facts: { ...facts, ...files }, growth, pictures });
  process.stdout.write(`${lines.join("\n")}\n`);
  process.exitCode = settled ? 0 : 1;
}
