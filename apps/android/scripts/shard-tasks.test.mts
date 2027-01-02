import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { extractModules, partitionModuleTasks, taskForModule } from "./shard-tasks.mts";

describe("Android shard tasks", () => {
  it.each(["lint", "test"] as const)(
    "covers every Android %s module once across shards without duplicates",
    async (kind) => {
      const settings = await readFile(
        resolve(import.meta.dirname, "../settings.gradle.kts"),
        "utf8",
      );

      const modules = extractModules(settings, kind);

      const shard1 = partitionModuleTasks({ current: 1, kind, modules, total: 2 });
      const shard2 = partitionModuleTasks({ current: 2, kind, modules, total: 2 });

      expect(shard1.length).toBeGreaterThan(0);
      expect(shard2.length).toBeGreaterThan(0);

      expect([...shard1, ...shard2].toSorted()).toStrictEqual(
        modules.map((modulePath) => taskForModule(modulePath, kind)).toSorted(),
      );
    },
  );

  it("includes newly added modules even without a recorded weight", () => {
    const modules = extractModules(
      'include(":feature:player", ":feature:brandnew", ":api")',
      "test",
    );

    const shard1 = partitionModuleTasks({ current: 1, kind: "test", modules, total: 2 });
    const shard2 = partitionModuleTasks({ current: 2, kind: "test", modules, total: 2 });

    expect([...shard1, ...shard2].toSorted()).toStrictEqual([
      ":api:test",
      ":feature:brandnew:testDebugUnitTest",
      ":feature:player:testDebugUnitTest",
    ]);
  });
});
