import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { publicTextProblem } from "./public-text.mts";

const GIT = String.raw`\bgit(?:\s+(?:-[Cc]\s+\S+|--no-pager|--[\w-]+=\S+))*\s+`;
const ARGS = String.raw`(?:[^;&|\n]*\s)?`;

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

const OWNERS_CLICK =
  "Approving or refusing a pending deployment, and changing what an environment asks for, are the owner's clicks: they put a build in front of every learner. Give them the run's link and wait.";

const API_TOOL = /\b(?:gh\s+api|curl)\b/u;
const API_CALL = /\b(?:gh\s+api|curl)\b(?:[^'";&|\n]|'[^']*'|"(?:\\.|[^"\\])*")*/gu;

/** `gh api` reads unless it's given a method or a body. `-iXPOST` and `-XPOST` are the same flag. */
const API_WRITE =
  /\s(?:-[a-z]*X[\s=]*|--method[\s=]+)(?:POST|PUT|PATCH|DELETE)\b|\s(?:-i?f|--(?:raw-)?field\b|--input\b)/iu;

const APPROVAL_PATH =
  /\/pending_deployments\b|\/deployment_protection_rule\b|\/environments\/[^/\s]+(?:\/?(?=[\s?]|$)|\/deployment[-_])/u;

const APPROVAL_MUTATION =
  /\b(?:approveDeployments|rejectDeployments|(?:create|update|delete)Environment)\b/u;

function unquoteWords(command: string): string {
  return command.replaceAll(
    /'(?<single>[^'\s;&|]*)'|"(?<double>[^"\s;&|]*)"/gu,
    "$<single>$<double>",
  );
}

function decidesDeployment(command: string): boolean {
  const typed = command.replaceAll("\\\n", " ");

  if (!API_TOOL.test(withoutQuotedText(typed))) {
    return false;
  }

  const joined = unquoteWords(typed);
  const calls = (joined.match(API_CALL) ?? []).map((call) => call.replaceAll(/['"]/gu, ""));

  // A GraphQL query can reach the call from a variable, a pipe or a heredoc.
  return (
    APPROVAL_MUTATION.test(command) ||
    calls.some(
      (call) => APPROVAL_PATH.test(call) && (call.startsWith("curl") || API_WRITE.test(call)),
    )
  );
}

const ISSUE_CREATE = /\bgh\b[^;&|\n]*?\sissue\s+(?:create|new)\b(?![^;&|\n]*\s(?:--help|-h)\b)/u;
const OTHER_REPO = /(?:--repo|-R)[\s=]+(?!(?:https:\/\/github\.com\/)?zoonk\/zoonk\b)\S/u;
const OUTSIDE_TASK = /(?:^|[\s;&|(])ZOONK_FIND_OUTSIDE_TASK=1\s/u;

const IN_TASK_FIND =
  "This checkout holds a task's commits, so check the find against the task first. A find that shares the task's cause, fix or the scope the user asked for, or that its outcome needs (more of the same problem, an eval to build, a comparison to run, drift), is part of the task: do it in this PR, and ask in the handoff for any step that waits on the user, such as a blind read. A bigger job, a fix of its own or a wait on the owner doesn't make it a separate issue (AGENTS.md, Scope and completion). A find outside the task goes to its own thread, which fixes it or files it; to file one from here (a screen-coverage finding, or one the user asked you to file), run `ZOONK_FIND_OUTSIDE_TASK=1 gh issue create …`.";

/**
 * Quoted strings and heredoc bodies are data, such as a commit message that names a flag. A quoted
 * plain word is code: the shell runs `"git"` as `git`.
 */
function withoutQuotedText(command: string): string {
  return command
    .replaceAll(/<<-?\s*['"]?(?<tag>\w+)['"]?\n[^]*?\n\s*\k<tag>(?=\n|$)/gu, "")
    .replaceAll(/'[^']*'|"(?:\\.|[^"\\])*"/gu, (quoted) => {
      const text = quoted.slice(1, -1);
      return /^[^'"\\\s;&|]+$/u.test(text) ? text : '""';
    });
}

export function blockedReason(command: string): string | null {
  const code = withoutQuotedText(command.replaceAll("\\\n", " "));

  return (
    RULES.find(({ pattern }) => pattern.test(code))?.reason ??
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

type Shell = { command: string; cwd: string };

const GH_WRITE =
  /\bgh\b[^;&|\n]*?\s(?<kind>(?:pr|issue|discussion)\s+(?:create|new|edit|comment|review|close|reopen)|api)\b/u;

const MAX_DRAFT_BYTES = 1_000_000;

const GH_COMMAND = /\bgh\s+(?:[^'";&|\n]|'[^']*'|"(?:\\.|[^"\\])*")+/gu;
const ARGUMENT = /(?:[^\s'"]|'[^']*'|"(?:\\.|[^"\\])*")+/gu;
const POST_FLAG = /^(?:--body-file|-F|--body|-b|--title|-t|--comment|-c)(?:=|$)/u;
const API_FLAG = /^(?:--field|-F|--raw-field|-f)(?:=|$)/u;

function fileProblem({ command, cwd, path }: Shell & { path: string }): string | null {
  if (path === "-") {
    const body = /<<-?\s*'(?<tag>\w+)'\n(?<body>[^]*?)\n\s*\k<tag>(?=\n|$)/u.exec(command)?.groups
      ?.body;

    return body === undefined
      ? "Use a draft file or a quoted heredoc so the text can be checked."
      : publicTextProblem(body);
  }

  if (!isAbsolute(path) && /(?:^|[\s;&(])cd\s/u.test(withoutQuotedText(command))) {
    return "Use an absolute draft path when changing directories.";
  }

  try {
    const file = resolve(cwd, path);
    const info = statSync(file);

    if (!info.isFile() || info.size > MAX_DRAFT_BYTES) {
      return "Use a regular file under 1 MB for the draft so it can be checked before posting.";
    }

    return publicTextProblem(readFileSync(file, "utf8"));
  } catch {
    return "Can't check the draft. Pass a readable, literal file path from the current directory.";
  }
}

type DraftArgument = Shell & { api: boolean; flag: string; raw: string };

function argumentProblem({ command, cwd, flag, raw, api }: DraftArgument): string | null {
  const value = raw.replaceAll(
    /'(?<single>[^']*)'|"(?<double>(?:\\.|[^"\\])*)"/gu,
    "$<single>$<double>",
  );

  const content = api ? /^(?:title|body)=(?<text>[^]*)$/u.exec(value)?.groups?.text : value;

  if (content === undefined) {
    return null;
  }

  if (/\$[({a-z_]|\u0060/iu.test(raw.replaceAll(/'[^']*'/gu, ""))) {
    return "Put the final text in a draft file or a literal argument so it can be checked.";
  }

  if (api && (flag === "-F" || flag === "--field") && content.startsWith("@")) {
    return fileProblem({ command, cwd, path: content.slice(1) });
  }

  return !api && (flag === "--body-file" || flag === "-F")
    ? fileProblem({ command, cwd, path: content })
    : publicTextProblem(content);
}

function postProblem({ command, cwd, post }: Shell & { post: string }): string | null {
  const kind = GH_WRITE.exec(withoutQuotedText(post))?.groups?.kind;

  if (!kind) {
    return null;
  }

  const api = kind === "api";
  const args = post.match(ARGUMENT) ?? [];

  for (const [index, arg] of args.entries()) {
    if ((api ? API_FLAG : POST_FLAG).test(arg)) {
      const [flag = ""] = arg.split("=");
      const raw = arg.includes("=") ? arg.slice(flag.length + 1) : (args[index + 1] ?? "");
      const problem = argumentProblem({ api, command, cwd, flag, raw });

      if (problem) {
        return problem;
      }
    }
  }

  return null;
}

function draftProblem({ command, cwd }: HookInput): string | null {
  const joined = command.replaceAll("\\\n", " ");

  if (GH_WRITE.test(withoutQuotedText(joined))) {
    for (const [post] of joined.matchAll(GH_COMMAND)) {
      const problem = postProblem({ command: joined, cwd, post });

      if (problem) {
        return problem;
      }
    }
  }

  return null;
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
    publicTextProblem(input.draft) ??
    draftProblem(input) ??
    issueReason(input, () => holdsTaskCommits(input.cwd));

  if (reason !== null) {
    process.stderr.write(`Blocked by the repository's command rules. ${reason}\n`);
    process.exitCode = 2;
  }
}
