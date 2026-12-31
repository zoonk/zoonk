import "server-only";
import { withTaughtWordings } from "../../language/words/taught-wordings";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type findPlayableStepRow } from "./lesson-rows";
import { loadPlayableSteps } from "./load-playable-steps";

/** One screen as this learner is asked it, with every wording that's right for them. */
export async function loadAskedStep({
  covered,
  row,
  userId,
}: {
  /** Its line was asked from memory, so it has the tiles the line is built from. */
  covered: boolean;
  row: NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;
  userId: string | null;
}): Promise<PlayableLibraryStep | undefined> {
  const [step] = await withTaughtWordings({
    languages: row.lesson,
    lessonIds: [row.lessonId],
    steps: await loadPlayableSteps({ lesson: row.lesson, metBefore: covered, rows: [row] }),
    userId,
  });

  return step;
}
