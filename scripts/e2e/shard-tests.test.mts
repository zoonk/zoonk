import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vitest";
import { partitionWeightedItems } from "./shard-partition.mts";
import { estimateFileWeight, listTestFiles, toPlaywrightFileRegex } from "./shard-tests.mts";

describe("duration-balanced test sharding", () => {
  it("partitions every file into exactly one shard with balanced total weights", () => {
    const items = [
      { key: "e2e/a-heavy.test.ts", weight: 60 },
      { key: "e2e/b-heavy.test.ts", weight: 50 },
      { key: "e2e/c-heavy.test.ts", weight: 40 },
      { key: "e2e/d-mid.test.ts", weight: 20 },
      { key: "e2e/e-mid.test.ts", weight: 15 },
      { key: "e2e/f-light.test.ts", weight: 10 },
      { key: "e2e/g-light.test.ts", weight: 5 },
    ];

    const shards = [1, 2, 3].map((current) => partitionWeightedItems({ current, items, total: 3 }));
    const combined = shards.flat().toSorted((left, right) => left.localeCompare(right));

    const expected = items
      .map(({ key }) => key)
      .toSorted((left, right) => left.localeCompare(right));

    assert.deepEqual(combined, expected);
    assert.equal(new Set(combined).size, items.length);

    const byFile = new Map(items.map(({ key, weight }) => [key, weight]));

    const loads = shards.map((shard) =>
      shard.reduce((sum, file) => sum + (byFile.get(file) ?? 0), 0),
    );

    assert.ok(Math.max(...loads) - Math.min(...loads) <= 15);
  });

  it("estimates weights for brand-new unlisted files from test counts", () => {
    const weight = estimateFileWeight({
      content: 'test("one", () => {});\ntest("two", () => {});\ntest.slow("three", () => {});\n',
      durations: {},
      file: "e2e/brand-new.test.ts",
      suite: "main",
    });

    assert.equal(weight, 13.5);
  });

  it("discovers Playwright .spec and .test files and escapes regex paths", async () => {
    const root = await mkdtemp(join(tmpdir(), "zoonk-shard-tests-"));

    try {
      await mkdir(join(root, "e2e/[locale]"), { recursive: true });

      await Promise.all([
        writeFile(join(root, "e2e/alpha.test.ts"), ""),
        writeFile(join(root, "e2e/gamma.spec.ts"), ""),
        writeFile(join(root, "e2e/helper.ts"), ""),
        writeFile(join(root, "e2e/[locale]/signin.test.ts"), ""),
      ]);

      const files = await listTestFiles({ directory: "e2e", root, suite: "main" });

      assert.deepEqual(files, [
        "e2e/[locale]/signin.test.ts",
        "e2e/alpha.test.ts",
        "e2e/gamma.spec.ts",
      ]);

      const pattern = new RegExp(toPlaywrightFileRegex("e2e/[locale]/signin.test.ts"), "u");

      assert.equal(pattern.test("/repo/apps/main/e2e/[locale]/signin.test.ts"), true);
      assert.equal(pattern.test("/repo/apps/main/e2e/[locale]/signin.test.ts.bak"), false);
      assert.equal(pattern.test("/repo/apps/main/e2e/l/signin.test.ts"), false);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
