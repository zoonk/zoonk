import { GIT } from "./shell-text.mts";

export const SWEEPS =
  "Stage only this change's own paths (`git add <path>…`, or `git add -A <path>…` with deletions), so another agent's work in the tree stays out of your commit.";

const GIT_ADD = new RegExp(String.raw`${GIT}add\b(?<args>[^;&|\n)]*)`, "gu");
/** The folder itself or one above it, however it's spelled. */
const WHOLE_TREE = /^(?:\.{1,2}\/?|(?:\.\.\/)+|:\/|:\(top|\*|\$\{?PWD\}?\/?|\$\(pwd)$/u;
const STAGES_NOTHING = /^(?:-n|--dry-run|-N|--intent-to-add)$/u;

/** What the shell takes out before a command sees its arguments: `2>&1`, `> file` and comments. */
function withoutRedirects(code: string): string {
  return code
    .replaceAll(/\s#[^\n]*/gu, "")
    .replaceAll(/\d*>&\d/gu, "")
    .replaceAll(/\d*>>?\s*[^\s;&|]+/gu, "");
}

/** `-A` with paths stages those paths, deletions included; alone it stages the whole tree. */
export function stagesEverything(code: string): boolean {
  return [...withoutRedirects(code).matchAll(GIT_ADD)].some(({ groups }) => {
    const args = (groups?.args ?? "").split(/\s+/u).filter(Boolean);

    const paths = args.filter((arg) => !arg.startsWith("-"));
    const all = args.some((arg) => arg === "-A" || arg === "--all");

    return (
      !args.some((arg) => STAGES_NOTHING.test(arg)) &&
      (paths.some((path) => WHOLE_TREE.test(path)) || (all && paths.length === 0))
    );
  });
}

export const SWALLOWED =
  "A pipeline exits with its last command's code, so `<check> | tail && git commit` commits even when the check fails. Send the check's output to a file and read that (`<check> > check.log 2>&1 && git commit …`), or start the command with `set -o pipefail;`.";

const FILTER = /^\s*(?:tail|head|grep|rg|sed|awk|cut|sort|uniq|wc|tee|less|tr|xargs echo)\b/u;
const FILTERED = /(?<!\|)\|(?!\|)\s*(?:tail|head|grep|rg|sed|awk|cut|sort|uniq|wc|tee|less)\b/u;

const COMMITS = new RegExp(String.raw`${GIT}(?:commit|push)\b`, "u");

/** Commands whose failure says nothing about the change, so a pipe after one hides no check. */
const READS =
  /^(?:cat|cut|date|echo|find|git(?:\s+(?:-[Cc]\s+\S+|--no-pager))*\s+(?:add|branch|commit|diff|fetch|log|ls-files|push|rev-parse|show|status)|grep|head|jq|ls|printf|rg|sed|sort|tail|wc)\b/u;

function isRead(part: string): boolean {
  return READS.test(part.replace(/^[\s({]*(?:\w+=\S*\s+)*/u, ""));
}

/** Whether a commit or push waits on a check whose exit code a pipe replaced. */
export function hidesFailedCheck(code: string): boolean {
  if (/\bpipefail\b/u.test(code)) {
    return false;
  }

  return withoutRedirects(code)
    .replaceAll(/(?<joins>&&|\|)\s*\n/gu, "$<joins> ")
    .split(/;|\n/u)
    .some((statement) => {
      const steps = statement.split("&&");

      return steps.some(
        (step, index) =>
          FILTERED.test(step) &&
          !step.split(/(?<!\|)\|(?!\|)/u).every((part) => isRead(part) || FILTER.test(part)) &&
          steps.slice(index + 1).some((later) => COMMITS.test(later)),
      );
    });
}

export const BY_NAME =
  "A name also matches the servers other agents run in their worktrees. Stop this checkout's own with `pnpm dev:stop`, a background command with your harness's stop tool, or `kill <pid>` with the process id you recorded when you started it (`<command> & echo $! > pid`).";

const KILL = /(?:^|[\s;&|(])(?:pkill|killall)\b(?<args>[^;&|\n)]*)/gu;

/** A signal of 0 only asks, and `-P` names a parent the agent recorded. */
export function killsByName(code: string): boolean {
  return (
    /\bpgrep\b[^;&\n]*\|\s*xargs\s+kill\b/u.test(code) ||
    [...code.matchAll(KILL)].some(({ groups }) => !/\s-(?:0|P)\b/u.test(groups?.args ?? ""))
  );
}
