/**
 * Writes the boards the player's sweep checks (`ZoonkTests/BoardCheckKeepsPlaceTests.swift`):
 * every activity screen and picture-options question main's preview plays, as the API sends it,
 * with the miss main's board sweep holds and checks.
 *
 * pnpm --filter apple fixtures:boards
 */
import { writeFile } from "node:fs/promises";
import { missedAnswer } from "@zoonk/player/preview/preview-answers";
import { previewEntries } from "@zoonk/player/preview/preview-catalog";

const FILE = new URL("../ZoonkTests/Fixtures/activity-boards.json", import.meta.url);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** The preview draws a new id for each picture; a board's own count keeps the file the same. */
function stableIds(board: unknown, boardId: string): unknown {
  let count = 0;

  return JSON.parse(JSON.stringify(board), (key, value: unknown) => {
    if (key === "id" && typeof value === "string" && UUID.test(value)) {
      count += 1;
      return `${boardId}-${count}`;
    }

    return value;
  });
}

const boards = previewEntries
  .filter((entry) => entry.id.startsWith("activity-") || entry.id === "picture-options")
  .flatMap((entry) => {
    const step = entry.screen("missed");
    const missed = missedAnswer(step);
    return missed ? [stableIds({ id: entry.id, missed, step }, entry.id)] : [];
  });

await writeFile(FILE, `${JSON.stringify(boards, null, 2)}\n`);
