/**
 * Writes the boards the player's sweep checks (`ZoonkTests/BoardCheckKeepsPlaceTests.swift`):
 * every activity screen, the picture-options question and the language boards whose words the
 * learner places that main's preview plays, as the API sends them, with the miss main's board
 * sweep holds and checks.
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

/**
 * Misses beside the preview's: the code runner's unedited program, which prints what its authored
 * hint describes, source comparison marks that use every key entry (a target and a passage that
 * isn't one), and a Punnett square filled in with one square wrong.
 */
const moreMisses: Record<string, { answer: Record<string, unknown>; suffix: string }> = {
  "activity-codeRunner": { answer: { kind: "output", output: "4950" }, suffix: "starterRun" },
  "activity-combinationGrid": {
    answer: { cells: ["Pp", "pp", "pp", "pp"], kind: "grid" },
    suffix: "filled",
  },
  "activity-sourceComparison": {
    answer: { ids: ["p2", "p1b"], kind: "selection" },
    suffix: "wrongMark",
  },
};

/** The language boards whose words the learner places, as main's sweep checks them. */
const PLACED_WORDS = new Set([
  "language-fillBlank",
  "language-reading",
  "language-reply",
  "language-reply-arabic",
  "language-reply-japanese",
  "listening",
]);

const boards = previewEntries
  .filter(
    (entry) =>
      entry.id.startsWith("activity-") ||
      entry.id === "picture-options" ||
      PLACED_WORDS.has(entry.id),
  )
  .flatMap((entry) => {
    const step = entry.screen("missed");
    const missed = missedAnswer(step);
    const more = moreMisses[entry.id];
    const id = more ? `${entry.id}-${more.suffix}` : null;

    return [
      ...(missed ? [stableIds({ id: entry.id, missed, step }, entry.id)] : []),
      ...(more && id
        ? [stableIds({ id, missed: { answer: more.answer, kind: "activity" }, step }, entry.id)]
        : []),
    ];
  });

await writeFile(FILE, `${JSON.stringify(boards, null, 2)}\n`);
