// Worktree setup's sweep imports this file before a new worktree has dependencies, so nothing it
// imports may come from node_modules.
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { run } from "./postgres.mts";

/** Where `pnpm pr:prove` keeps each checkout's base side, beside an `<id>.owner` file naming that checkout. */
const PROVE_BASES = path.join(homedir(), ".cache", "zoonk", "prove-base");

function readOwner(file: string): string {
  try {
    return readFileSync(file, "utf8").trim();
  } catch {
    return "";
  }
}

function listBases(): string[] {
  try {
    return readdirSync(PROVE_BASES, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name);
  } catch {
    return [];
  }
}

/**
 * A base checkout `pnpm pr:prove` made for a checkout that's gone has no one left to use it. The
 * next `pnpm worktree:setup` drops its databases, as it does a removed worktree's.
 */
export async function removeOrphanedProveBases({
  dryRun,
  isBusy,
  report,
  repository,
}: {
  dryRun: boolean;
  isBusy: (directory: string) => boolean;
  report: (line: string) => void;
  repository: string;
}): Promise<void> {
  const orphans = listBases().filter((name) => {
    const owner = readOwner(path.join(PROVE_BASES, `${name}.owner`));
    return owner && !existsSync(owner) && !isBusy(path.join(PROVE_BASES, name));
  });

  for (const name of orphans) {
    const base = path.join(PROVE_BASES, name);

    if (dryRun) {
      report(`Would remove ${base}`);
    } else {
      // oxlint-disable-next-line no-await-in-loop -- git changes one worktree at a time
      await run({ args: ["worktree", "remove", "--force", base], command: "git", cwd: repository })
        .then(async () =>
          run({ args: ["branch", "-D", `prove-base/${name}`], command: "git", cwd: repository }),
        )
        .then(() => {
          rmSync(`${base}.owner`, { force: true });
          report(`Removed ${base}, since the checkout it served is gone`);
        })
        .catch((error: unknown) => {
          report(`Kept ${base}: ${error instanceof Error ? error.message : String(error)}`);
        });
    }
  }
}
