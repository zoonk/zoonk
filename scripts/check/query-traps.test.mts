import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { packageTypeProblems } from "./package-types.mts";
import { nullCheckProblems } from "./query-traps.mts";

const PACKAGES = resolve(import.meta.dirname, "../../packages");

const QUERIES = `import { db } from "${PACKAGES}/db/src/index";

export async function readTitle(id: string, maybeId?: string) {
  const goal = await db.query.goals.findFirst({ where: { id } });
  if (goal === null) { return ""; }
  if (!goal || goal.targetDate === null) { return ""; }
  await db.query.goals.findFirst({ where: { id: maybeId } });
  await db.query.goals.findFirst({ where: { id: { eq: maybeId } } });
  await db.query.goals.findFirst({ where: { ...(maybeId && { id: maybeId }) } });
  return goal.title;
}
`;

test("the real tools report a row compared with null and a filter value that may be undefined", async () => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "query-traps-")));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  const file = join(folder, "queries.ts");
  const project = join(folder, "tsconfig.json");
  writeFileSync(file, QUERIES);

  writeFileSync(
    project,
    JSON.stringify({
      compilerOptions: { types: [] },
      extends: `${PACKAGES}/tsconfig/base.json`,
      files: ["queries.ts"],
    }),
  );

  const [nullChecks, filters] = await Promise.all([
    nullCheckProblems([file]),
    packageTypeProblems(project),
  ]);

  expect(nullChecks).toStrictEqual([
    expect.stringMatching(/queries\.ts:5: this value is never null/u),
  ]);

  expect(filters).toStrictEqual([
    expect.stringMatching(/queries\.ts:7: this filter may be undefined/u),
    expect.stringMatching(/queries\.ts:8: this filter may be undefined/u),
  ]);
}, 30_000);
