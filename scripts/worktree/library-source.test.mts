import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readLibrarySource } from "./library-source.mts";

const roots: string[] = [];

function makeCheckout(): { root: string; write: (file: string, text: string) => void } {
  const root = mkdtempSync(join(tmpdir(), "zoonk-library-source-"));
  roots.push(root);

  const write = (file: string, text: string) => {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };

  write("packages/db/src/migrations/app/20260101T0000_baseline/ops.json", '["create lessons"]');

  write("packages/db/src/prisma/seed/library/lesson.ts", "export const lesson = 1;");
  write("packages/db/src/prisma/seed-library.ts", "await writeSeedLibrary();");
  write("packages/db/src/prisma/seed.ts", "await seed();");
  write("packages/utils/src/identity-key.ts", 'export const key = "old";');

  return { root, write };
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

describe(readLibrarySource, () => {
  it.each([
    [
      "a new migration",
      "packages/db/src/migrations/app/20260102T0000_reset_lessons/ops.json",
      '["reset lessons"]',
    ],
    [
      "an edited seed file",
      "packages/db/src/prisma/seed/library/lesson.ts",
      "export const lesson = 2;",
    ],
    [
      "an edited Library entry",
      "packages/db/src/prisma/seed-library.ts",
      "await writeSeedLibrary({});",
    ],
    ["an edited seed utility", "packages/utils/src/identity-key.ts", 'export const key = "new";'],
  ])("changes with %s", async (_name, file, text) => {
    const { root, write } = makeCheckout();
    const before = await readLibrarySource(root);

    write(file, text);

    await expect(readLibrarySource(root)).resolves.not.toBe(before);
  });

  it("stays the same for files the Library isn't written from", async () => {
    const { root, write } = makeCheckout();
    const before = await readLibrarySource(root);

    write("packages/db/src/prisma/seed.ts", "await seed({ learners: true });");
    write("packages/db/src/migrations/app/refs/db.json", "{}");
    write("packages/utils/src/identity-key.test.ts", 'export const test = "utility test";');

    await expect(readLibrarySource(root)).resolves.toBe(before);
  });
});
