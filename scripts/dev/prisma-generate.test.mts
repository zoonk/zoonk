import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { prismaInputs } from "./prisma-generate.mts";

const DATABASE_PACKAGE = join(import.meta.dirname, "../../packages/db");

function copy() {
  const directory = join(mkdtempSync(join(tmpdir(), "prisma-inputs-")), "db");

  cpSync(DATABASE_PACKAGE, directory, {
    filter: (source) => !/\/(?:generated|migrations|node_modules)(?:\/|$)/u.test(source),
    recursive: true,
  });

  mkdirSync(join(directory, "node_modules/prisma"), { recursive: true });
  writeFileSync(join(directory, "node_modules/prisma/package.json"), '{"version":"7.0.0"}');
  return directory;
}

test("the client counts as current until a schema file or the installed prisma changes", () => {
  const directory = copy();
  const before = prismaInputs(directory);

  expect(prismaInputs(directory)).toBe(before);

  writeFileSync(join(directory, "src/prisma/models/extra.prisma"), "model Extra { id Int @id }\n");

  const changed = prismaInputs(directory);

  expect(changed).not.toBe(before);

  writeFileSync(join(directory, "node_modules/prisma/package.json"), '{"version":"7.1.0"}');

  expect(prismaInputs(directory)).not.toBe(changed);
});
