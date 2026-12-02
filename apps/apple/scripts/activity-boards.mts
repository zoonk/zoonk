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

const boards = previewEntries
  .filter((entry) => entry.id.startsWith("activity-") || entry.id === "picture-options")
  .flatMap((entry) => {
    const step = entry.screen("missed");
    const missed = missedAnswer(step);
    return missed ? [{ id: entry.id, missed, step }] : [];
  });

await writeFile(FILE, `${JSON.stringify(boards, null, 2)}\n`);
