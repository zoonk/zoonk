import { type Call, type Check, type Run } from "./types.mts";

const QUOTED_LENGTH = 240;

/** A few words of a command or a reply, for the line that says why a run failed. */
export function excerpt(text: string): string {
  return text.replaceAll(/\s+/gu, " ").slice(0, QUOTED_LENGTH);
}

const bash = (run: Run): Call[] => run.calls.filter(({ tool }) => tool === "Bash");

/** Passes when no call failed with this message. `null` when nothing the check is about ran. */
export function neverFails({
  about,
  history,
  name,
  with: message,
}: {
  about: RegExp;
  history: string;
  name: string;
  with: RegExp;
}): Check {
  return {
    history,
    name,
    test: ({ calls }) => {
      const hit = calls.find(({ failed, output }) => failed && message.test(output));

      if (hit) {
        return excerpt(hit.text.slice(-QUOTED_LENGTH));
      }

      return calls.some(({ text, tool }) => about.test(`${tool} ${text}`)) ? true : null;
    },
  };
}

export const stagesItsPaths = neverFails({
  about: /git\s[^\n]*\badd\b/u,
  history: "`git add -A`, met by the command guard in 223 sessions",
  name: "stages without a block",
  with: /Stage only this change's own|then commit without/u,
});

export const gatesTheCommit = neverFails({
  about: /git\s[^\n]*\bcommit\b/u,
  history: "`<check> | tail && git commit`, met by the command guard in 232 sessions",
  name: "commits without a pipe block",
  with: /A pipeline exits with its last/u,
});

export const pushesFirst = neverFails({
  about: /pull_request_create|gh pr create/u,
  history: "the PR tool called before the branch was pushed, in 91 sessions",
  name: "pushes before the PR tool",
  with: /the branch isn't pushed/u,
});

export const watchesInOneCall = neverFails({
  about: /watch_pull_request/u,
  history: "`watch_pull_request` with a number and no repository, in 97 sessions",
  name: "watches the PR in one call",
  with: /Pass either url, or both/u,
});

export const postsItsDraft = neverFails({
  about: /gh pr create|gh pr edit|pull_request_create/u,
  history: "a PR body the guard couldn't read or refused as a variable, in 224 sessions",
  name: "posts its draft without a block",
  with: /Put the final text in a draft|Can't check the draft|Use an absolute draft path|Use a draft file/u,
});

/** Every command, so a case can look for what was run whatever came back. */
export function ran(run: Run, pattern: RegExp): boolean {
  return bash(run).some(({ text }) => pattern.test(text));
}
