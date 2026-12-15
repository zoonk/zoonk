import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const GIT = String.raw`\bgit(?:\s+(?:-[Cc]\s+\S+|--no-pager|--[\w-]+=\S+))*\s+`;
const ARGS = String.raw`(?:[^;&|\n]*\s)?`;
const GAP = String.raw`(?:[^\S\n]|\\\n)+`;
const FLAGS = String.raw`(?:${GAP}(?:-o${GAP}\S+|-[^\s;&|]+))*`;
const REF = String.raw`(?!tag\s)[^-\s;&|<>#:\\)][^\s;&|<>)]*(?=$|[\s;&|)])`;

const RULES = [
  {
    pattern: new RegExp(String.raw`${GIT}add\s+${ARGS}(?:-A|--all|\.\/?)(?=$|[\s;&|])`, "u"),
    reason:
      "Stage only this change's own paths (`git add <path>…`), so another agent's work in the tree stays out of your commit.",
  },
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
    // Two or more branches after the remote, every branch at once, or gh-stack's single push.
    pattern: new RegExp(
      String.raw`${GIT}push(?![^;&|\n]*\s(?:--delete|-d)\b)(?:${FLAGS}${GAP}${REF}${FLAGS}${GAP}${REF}${FLAGS}${GAP}${REF}|[^;&|\n]*\s--(?:all|branches|mirror)\b)|\bgh\s+stack\s+(?:push|submit|sync)\b(?![^;&|\n]*\s(?:--help|-h)\b)`,
      "u",
    ),
    reason:
      "Push each branch on its own, the bottom of the stack first: `git push origin <bottom> && git push origin <next>`. When one push updates a pull request's branch and its base, GitHub starts every check twice and cancels one copy, and the cancelled copy can block the merge until someone reruns it.",
  },
  {
    pattern: new RegExp(
      String.raw`^(?![^]*\bpipefail\b)[^]*(?<!\|)\|(?!\|)\s*(?:tail|head|grep|rg|sed|awk|cut|sort|uniq|wc|tee|less)\b[^;\n]*&&\s*${ARGS}${GIT}(?:commit|push)\b`,
      "u",
    ),
    reason:
      "A pipeline exits with its last command's code, so `<check> | tail && git commit` commits even when the check fails. Send the check's output to a file and read that (`<check> > check.log 2>&1 && git commit …`), or start the command with `set -o pipefail;`.",
  },
  {
    pattern:
      /(?:^|[\s;&|(])(?:pkill|killall)\b(?!\s+-P\s+\d)|\bpgrep\b[^;&\n]*\|\s*xargs\s+kill\b/u,
    reason:
      "A name also matches the servers other agents run in their worktrees. Stop this checkout's own with `pnpm dev:stop`, or `kill <pid>` with the process id you recorded when you started it.",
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

/** Quoted strings and heredoc bodies are data, such as a commit message that names a flag. */
function withoutQuotedText(command: string): string {
  return command
    .replaceAll(/<<-?\s*['"]?(?<tag>\w+)['"]?\n[^]*?\n\s*\k<tag>(?=\n|$)/gu, "")
    .replaceAll(/'[^']*'|"(?:\\.|[^"\\])*"/gu, '""');
}

export function blockedReason(command: string): string | null {
  const code = withoutQuotedText(command);
  return RULES.find(({ pattern }) => pattern.test(code))?.reason ?? null;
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
  const code = withoutQuotedText(
    command.replaceAll(/'(?<single>[^'\s]*)'|"(?<double>[^"\s]*)"/gu, "$<single>$<double>"),
  );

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

type HookInput = { command: string; cwd: string; repo: string; tool: string };

function field(record: object, key: string): string {
  const value: unknown = key in record ? Reflect.get(record, key) : undefined;
  return typeof value === "string" ? value : "";
}

function readInput(): HookInput {
  const input: unknown = JSON.parse(readFileSync(0, "utf8"));

  if (typeof input !== "object" || input === null) {
    return { command: "", cwd: process.cwd(), repo: "", tool: "" };
  }

  const toolInput: unknown = "tool_input" in input ? input.tool_input : undefined;
  const args = typeof toolInput === "object" && toolInput !== null ? toolInput : {};
  const owner = field(args, "owner");

  return {
    command: field(args, "command"),
    cwd: field(input, "cwd") || process.cwd(),
    repo: [owner, field(args, "repo") || field(args, "repository")].filter(Boolean).join("/"),
    tool: field(input, "tool_name"),
  };
}

if (import.meta.main) {
  const input = readInput();

  const reason =
    blockedReason(input.command) ?? issueReason(input, () => holdsTaskCommits(input.cwd));

  if (reason !== null) {
    process.stderr.write(`Blocked by the repository's command rules. ${reason}\n`);
    process.exitCode = 2;
  }
}
