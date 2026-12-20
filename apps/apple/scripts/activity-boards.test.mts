import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { boards } from "./activity-boards.mts";

test("keeps the iPhone board sweep in sync with the player's previews", async () => {
  const file = new URL("../ZoonkTests/Fixtures/activity-boards.json", import.meta.url);
  const committed: unknown = JSON.parse(await readFile(file, "utf8"));

  expect(committed, "Run pnpm --filter apple fixtures:boards").toStrictEqual(boards);
});
