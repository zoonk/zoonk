import { readFileSync } from "node:fs";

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
    pattern: /\bgh\s+pr\s+merge\b/u,
    reason: "The user reviews and merges every pull request. Mark it ready and hand it back.",
  },
];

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

function readCommand(): string {
  const input: unknown = JSON.parse(readFileSync(0, "utf8"));

  if (typeof input !== "object" || input === null || !("tool_input" in input)) {
    return "";
  }

  const toolInput: unknown = input.tool_input;

  if (typeof toolInput !== "object" || toolInput === null || !("command" in toolInput)) {
    return "";
  }

  return typeof toolInput.command === "string" ? toolInput.command : "";
}

if (import.meta.main) {
  const reason = blockedReason(readCommand());

  if (reason !== null) {
    process.stderr.write(`Blocked by the repository's command rules. ${reason}\n`);
    process.exitCode = 2;
  }
}
