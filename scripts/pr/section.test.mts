import assert from "node:assert/strict";
import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { checkFixture } from "./check-fixture.mts";
import { writeSection } from "./section.mts";

test("prints every attachment in batches the GitHub CLI accepts", async () => {
  const { capture, repository, shot } = checkFixture();
  const files = Array.from({ length: 51 }, (_, index) => `picture-${index}.png`);
  const { folder } = capture(files.map((file) => shot({ file })));
  const out = join(repository, "media");
  mkdirSync(out);
  renameSync(folder, join(out, "after"));

  const { report, written } = await writeSection({ out, repository });
  assert.ok(written, report);

  const batches = report
    .split("\n")
    .filter((line) => line.includes("--attach "))
    .map((line) =>
      [...line.matchAll(/--attach '?(?<file>[^'\s]+)'?/gu)].map((match) => match.groups?.file),
    );

  assert.deepEqual(
    batches.map((batch) => batch.length),
    [50, 1],
  );

  assert.deepEqual(new Set(batches.flat()), new Set(files.map((file) => `media/after/${file}`)));
  assert.match(report, /save the posted body over the body file .* gh pr edit --body-file/u);
});
