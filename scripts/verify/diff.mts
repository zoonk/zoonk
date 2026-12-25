/* oxlint-disable no-console -- This CLI prints the checklist it builds. */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { getString, isJsonObject } from "../../packages/utils/src/json.ts";
import { auditClones } from "./clones.mts";
import { addsVulnerability, auditDependencies } from "./dependencies.mts";
import {
  type ChangedFile,
  TEST_WEIGHT_TRAILER,
  auditDiff,
  auditTestWeight,
  parseDiff,
  renderAudit,
  ruleId,
} from "./diff-audit.mts";
import { auditDuplication } from "./duplication.mts";
import { type Workspace } from "./plan-check.mts";
import { renderPlan } from "./plan-render.mts";
import { planChecks } from "./plan.mts";
import { auditStrings } from "./strings.mts";
import { auditWaterfalls } from "./waterfalls.mts";

const USAGE = `Usage: pnpm verify:diff [--base <ref>] [--plan] [--json] [--copies]

Reads uncommitted work against HEAD, or the branch against its merge base with --base.

  (default)     the questions the diff raises, by reviewer; exits 1 on an item marked must fix
  --plan        the checks the changed paths need, before each commit and before the PR is marked
                ready, with what each needs running and what to report, then the questions a path
                can't answer; always exits 0
  --json        the same as JSON: { base, mergeBase, files, items, dependencies, blocking } with
                --plan's { checks, questions } as "plan"; each item has a stable id, its file and
                lines, whether it blocks, and its question
  --copies      only the code the branch copied, as \`pnpm check\` runs it
  --base <ref>  compare with the merge base of HEAD and <ref> (HEAD by default)`;

const repository = resolve(import.meta.dirname, "../..");
const OUTPUT_LIMIT_MB = 256;
const OUTPUT_LIMIT = OUTPUT_LIMIT_MB * 1024 * 1024;

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    copies: { default: false, type: "boolean" },
    help: { default: false, short: "h", type: "boolean" },
    json: { default: false, type: "boolean" },
    plan: { default: false, type: "boolean" },
  },
});

if (values.help) {
  console.log(USAGE);
  // oxlint-disable-next-line unicorn/no-process-exit -- --help prints the usage and stops before reading git.
  process.exit(0);
}

function git(args: string[]): string {
  return execFileSync("git", args, { cwd: repository, encoding: "utf8", maxBuffer: OUTPUT_LIMIT });
}

/**
 * A pull request's checkout in CI is GitHub's merge of it, whose first parent is the base branch's
 * tip. Other CI runs check commits a pull request already answered for.
 */
function copiesBase(): string {
  if (!process.env.CI) {
    return "origin/main";
  }

  return process.env.GITHUB_EVENT_NAME === "pull_request" ? "HEAD^1" : "HEAD";
}

const baseRef = values.base ?? (values.copies ? copiesBase() : "HEAD");
const base = mergeBase();

function mergeBase(): string {
  try {
    return git(["merge-base", "--", "HEAD", baseRef]).trim();
  } catch (error) {
    throw new Error(`No history shared with ${baseRef}. Fetch it first: git fetch origin main`, {
      cause: error,
    });
  }
}

function read(path: string): string {
  try {
    return readFileSync(join(repository, path), "utf8");
  } catch {
    return "";
  }
}

function lines(output: string): string[] {
  return output.split("\n").filter(Boolean);
}

function readBefore(): Map<string, string> {
  const paths = lines(git(["diff", "--name-only", "--no-renames", "--diff-filter=a", base, "--"]));

  const output = execFileSync("git", ["cat-file", "--batch"], {
    cwd: repository,
    input: paths.map((path) => `${base}:${path}\n`).join(""),
    maxBuffer: OUTPUT_LIMIT,
  });

  const before = new Map<string, string>();
  let at = 0;

  for (const path of paths) {
    const start = output.indexOf("\n", at) + 1;
    const end = start + Number(output.toString("utf8", at, start).trim().split(" ").at(-1));
    before.set(path, output.toString("utf8", start, end));
    at = end + 1;
  }

  return before;
}

const before = readBefore();

const untracked: ChangedFile[] = lines(git(["ls-files", "--others", "--exclude-standard"]))
  .map((path) => ({ content: read(path), path }))
  .filter(({ content }) => !content.includes("\0"))
  .map(({ content, path }) => ({
    added: content.split("\n").map((text, index) => ({ line: index + 1, text })),
    created: true,
    path,
    removed: [],
  }));

const files = [
  // A rename counts as a new file, so `.env.example` renamed to `.env` meets the same checks.
  ...parseDiff(
    git([
      "diff",
      "--unified=0",
      "--no-color",
      "--no-ext-diff",
      "--no-renames",
      base,
      "--",
      ":(exclude)apps/evals/eval-results",
    ]),
  ),
  ...untracked,
];

const tracked = lines(
  git([
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    "apps",
    "packages",
    "scripts",
  ]),
);

const testWeightReason = git([
  "log",
  `--format=%(trailers:key=${TEST_WEIGHT_TRAILER},valueonly)`,
  `${base}..HEAD`,
]).trim();

const flags = values.copies
  ? auditClones(files, tracked, { before, read })
  : [
      ...auditDiff(files, (path) => /^\s*["']use client["']/mu.test(read(path))),
      ...auditTestWeight(files, { isBranch: baseRef !== "HEAD", reason: testWeightReason }),
      ...auditWaterfalls(files, read),
      ...auditDuplication(files, tracked, { before, read }),
      ...auditStrings(files, { read, readBase: (path) => before.get(path) ?? "" }),
    ];

function workspaces(): Workspace[] {
  return ["apps", "packages"]
    .filter((group) => existsSync(join(repository, group)))
    .flatMap((group) =>
      readdirSync(join(repository, group)).flatMap((name) => {
        const manifest = read(`${group}/${name}/package.json`);

        if (!manifest) {
          return [];
        }

        const parsed: unknown = JSON.parse(manifest);
        const scripts = isJsonObject(parsed) && isJsonObject(parsed.scripts) ? parsed.scripts : {};

        return [
          {
            dir: `${group}/${name}`,
            name: getString(parsed, "name") ?? name,
            scripts: Object.keys(scripts),
          },
        ];
      }),
    );
}

const plan =
  values.plan &&
  planChecks({
    base: baseRef,
    deleted: lines(git(["diff", "--name-only", "--no-renames", "--diff-filter=D", base, "--"])),
    files,
    flags,
    tracked,
    workspaces: workspaces(),
  });

const heading = `${files.length} changed files against ${baseRef} (merge base ${base.slice(0, 12)})`;

// What production installs changes only through the lockfile or the workspace's overrides.
const installsChanged = files.some((file) =>
  ["pnpm-lock.yaml", "pnpm-workspace.yaml"].includes(file.path),
);

const dependencies =
  installsChanged && !values.plan && !values.copies ? auditDependencies(repository, base) : [];

const blocking =
  flags.filter((flag) => flag.rule.blocks).length + Number(addsVulnerability(dependencies));

if (values.json) {
  const items = flags.map(({ lines: at, path, rule, sample }) => ({
    blocks: Boolean(rule.blocks),
    id: ruleId(rule.name),
    lines: at,
    name: rule.name,
    path,
    question: rule.question,
    role: rule.role,
    sample,
  }));

  console.log(
    JSON.stringify(
      {
        base: baseRef,
        blocking,
        dependencies,
        files: files.map((file) => file.path),
        items,
        mergeBase: base,
        ...(plan ? { plan } : {}),
      },
      null,
      2,
    ),
  );
} else if (plan) {
  console.log(renderPlan(plan, `# Verify plan: ${heading}`));
} else {
  console.log(
    [
      `# Diff audit: ${heading}`,
      "",
      flags.length + dependencies.length === 0
        ? "Nothing to question."
        : "Answer each item in your report: fix it, or say why it's right. Items marked **must fix** block.",
      "",
      ...renderAudit(flags),
      ...dependencies,
    ].join("\n"),
  );
}

process.exitCode = blocking > 0 && !values.plan ? 1 : 0;
