import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { billedReason } from "./billed-commands.mts";
import { OWNERS_CLICK, decidesDeployment } from "./deployment-approval.mts";
import { type Shell, draftProblem } from "./public-draft.mts";
import { publicTextProblem } from "./public-text.mts";
import {
  BY_NAME,
  SWALLOWED,
  SWEEPS,
  hidesFailedCheck,
  killsByName,
  stagesEverything,
} from "./risky-commands.mts";
import { GIT, withoutQuotedText } from "./shell-text.mts";

const ARGS = String.raw`(?:[^;&|\n]*\s)?`;

const RULES = [
  {
    pattern: new RegExp(
      String.raw`${GIT}commit\s+${ARGS}(?:--all|-[a-zA-Z]*a[a-zA-Z]*)(?=$|[\s;&|])`,
      "u",
    ),
    reason: "Stage this change's paths with `git add <path>…`, then commit without `-a`.",
  },
  {
    pattern: new RegExp(String.raw`${GIT}commit\b[^;&|\n]*--amend\b`, "u"),
    reason: "Add a new commit instead: amending rewrites history other agents may have pulled.",
  },
  {
    pattern: /\bgit\b[^;&|\n]*--no-verify\b/u,
    reason: "Fix what the hook reports instead of skipping it.",
  },
  {
    pattern: /\bgit\b[^;&|\n]*\bpush\b[^;&|\n]*(?:--force(?:-with-lease)?\b|\s-f\b)/u,
    reason:
      "Push new commits instead: a force-push rewrites a branch other agents and reviewers have pulled.",
  },
  {
    pattern:
      /(?:^|[\s;&|(/])(?<!\b(?:dev:render|render\.mts)\b[^;&|\n]*)[Bb]lender\s(?:[^;&|\n]*\s)?(?:-b|--background)(?=$|[\s;&|])/u,
    reason:
      "Renders take turns on the GPU, since two tasks rendering at once hang it: `pnpm dev:render blender --background …`. A script that starts Blender starts each one the same way.",
  },
  {
    pattern: /\bgh\s+pr\s+merge\b/u,
    reason: "The user reviews and merges every pull request. Mark it ready and hand it back.",
  },
];

const ISSUE_CREATE = /\bgh\b[^;&|\n]*?\sissue\s+(?:create|new)\b(?![^;&|\n]*\s(?:--help|-h)\b)/u;
const OTHER_REPO = /(?:--repo|-R)[\s=]+(?!(?:https:\/\/github\.com\/)?zoonk\/zoonk\b)\S/u;
const OUTSIDE_TASK = /(?:^|[\s;&|(])ZOONK_FIND_OUTSIDE_TASK=1\s/u;

const IN_TASK_FIND =
  "This checkout holds a task's commits, so check the find against the task first. A find that shares the task's cause, fix or the scope the user asked for, or that its outcome needs (more of the same problem, an eval to build, a comparison to run, drift), is part of the task: do it in this PR, and ask in the handoff for any step that waits on the user, such as a blind read. A bigger job, a fix of its own or a wait on the owner doesn't make it a separate issue (AGENTS.md, Scope and completion). A find outside the task goes to its own thread, which fixes it or files it; to file one from here (a screen-coverage finding, or one the user asked you to file), run `ZOONK_FIND_OUTSIDE_TASK=1 gh issue create …`.";

export function blockedReason(command: string): string | null {
  const code = withoutQuotedText(command.replaceAll("\\\n", " "));

  return (
    RULES.find(({ pattern }) => pattern.test(code))?.reason ??
    (stagesEverything(code) ? SWEEPS : null) ??
    (hidesFailedCheck(code) ? SWALLOWED : null) ??
    (killsByName(code) ? BY_NAME : null) ??
    billedReason({ code }) ??
    (decidesDeployment(command) ? OWNERS_CLICK : null)
  );
}

/**
 * Filing a zoonk/zoonk issue from a task's checkout is where agents split off work the task
 * covers, so it stops once with the test. `tool` is an issue tool (T3 Code's, Codex's GitHub app),
 * which takes no command; `repo` is the repository it names, if any.
 */
export function issueReason(
  { command, repo = "", tool }: { command: string; repo?: string; tool: string },
  holdsTask: () => boolean,
): string | null {
  const code = withoutQuotedText(command);

  const files = tool.endsWith("create_issue")
    ? repo === "" || repo.endsWith("zoonk/zoonk")
    : ISSUE_CREATE.test(code) && !OTHER_REPO.test(code) && !OUTSIDE_TASK.test(code);

  return files && holdsTask() ? IN_TASK_FIND : null;
}

/** Commits on HEAD that main doesn't have mean an agent is partway through a task here. */
function holdsTaskCommits(cwd: string): boolean {
  try {
    const ahead = execFileSync("git", ["rev-list", "--count", "origin/main..HEAD"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });

    return Number(ahead.trim()) > 0;
  } catch {
    return false;
  }
}

type HookInput = Shell & { draft: string; repo: string; tool: string };

function field(record: object, key: string): string {
  const value: unknown = key in record ? Reflect.get(record, key) : undefined;
  return typeof value === "string" ? value : "";
}

function commentBodies(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item: unknown) =>
    typeof item === "object" && item !== null ? field(item, "body") : "",
  );
}

function draftText(args: object): string {
  return [
    ...["title", "body", "comment", "review"].map((key) => field(args, key)),
    ...commentBodies("comments" in args && args.comments),
    ...commentBodies("file_comments" in args && args.file_comments),
  ].join("\n");
}

function readInput(): HookInput {
  const input: unknown = JSON.parse(readFileSync(0, "utf8"));

  if (typeof input !== "object" || input === null) {
    return { command: "", cwd: process.cwd(), draft: "", repo: "", tool: "" };
  }

  const toolInput: unknown = "tool_input" in input ? input.tool_input : undefined;
  const args = typeof toolInput === "object" && toolInput !== null ? toolInput : {};
  const owner = field(args, "owner");

  return {
    command: field(args, "command"),
    cwd: field(input, "cwd") || process.cwd(),
    draft: draftText(args),
    repo: [owner, field(args, "repo") || field(args, "repository")].filter(Boolean).join("/"),
    tool: field(input, "tool_name"),
  };
}

if (import.meta.main) {
  const input = readInput();

  const reason =
    blockedReason(input.command) ??
    billedReason({ code: "", tool: input.tool }) ??
    publicTextProblem(input.draft) ??
    draftProblem(input) ??
    issueReason(input, () => holdsTaskCommits(input.cwd));

  if (reason !== null) {
    process.stderr.write(`Blocked by the repository's command rules. ${reason}\n`);
    process.exitCode = 2;
  }
}
