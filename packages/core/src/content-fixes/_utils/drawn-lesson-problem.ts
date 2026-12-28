import { type TransactionClient } from "@zoonk/db";
import { drawingOfScreens } from "../../library/drawings/drawing-of-screens";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type StoredChange } from "../contract";

/** Changes a lesson's screens or map by themselves, away from the words they were made from. */
function editsScreens(change: StoredChange): boolean {
  if (change.model === "Step") {
    return change.op === "set" || change.op === "setOptions";
  }

  return (
    change.model === "Lesson" &&
    ((change.op === "setScreens" && change.proposal !== null) ||
      (change.op === "set" && change.fields.some(({ field }) => field === "summary")))
  );
}

/**
 * A lesson on a drawing is made whole, its screens and map from its words, so a screen changed alone
 * would go back to what it said with the next fix.
 */
export async function drawnLessonProblem(
  db: TransactionClient,
  { changes, lessonId }: { changes: readonly StoredChange[]; lessonId: string },
): Promise<string | null> {
  if (!changes.some((change) => editsScreens(change))) {
    return null;
  }

  const screens = await db.query.steps.findMany({
    columns: { content: true },
    where: { lessonId, ...CURRENT_STEPS },
  });

  return drawingOfScreens(screens)
    ? "This lesson is written on a drawing, so its screens change with it: pnpm zoonk staff drawings get, edit its words or its drawing, and propose that (Lesson setDrawing)."
    : null;
}
