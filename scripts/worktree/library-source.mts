import { createHash } from "node:crypto";
import { glob, readFile } from "node:fs/promises";
import { join } from "node:path";

/** Cache key for the Library seed, including the utilities that determine its stored rows. */
export async function readLibrarySource(worktree: string): Promise<string> {
  const found = await Array.fromAsync(
    glob(
      [
        "packages/db/src/prisma/migrations/**/*.sql",
        "packages/db/src/prisma/seed/**/*.ts",
        "packages/db/src/prisma/seed-library.ts",
        "packages/utils/package.json",
        "packages/utils/src/**/*.ts",
      ],
      { cwd: worktree, exclude: ["packages/utils/src/**/*.test.ts"] },
    ),
  );

  const files = found.toSorted();
  const contents = await Promise.all(files.map((file) => readFile(join(worktree, file))));
  const hash = createHash("sha256");

  for (const [index, file] of files.entries()) {
    hash.update(file).update(contents[index] ?? "");
  }

  return hash.digest("hex");
}
