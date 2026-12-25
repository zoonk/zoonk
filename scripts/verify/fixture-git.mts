import { execFileSync } from "node:child_process";

/** Runs git in a test's throwaway repository, whatever the machine's own identity and signing. */
export function gitIn(root: string) {
  return (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "commit.gpgsign=false",
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        ...args,
      ],
      { cwd: root },
    );
}
