import { type HeldStart } from "@zoonk/core/sessions/completion-queue-contract";
import { type TodayView } from "@zoonk/core/view-models/today/get-today-view";
import { findShownAllowance } from "../_components/allowance-item";
import { type DayStep } from "../session/session-types";
import { isFinished } from "./today-queue";

type CapDay = Pick<TodayView, "allowance"> & {
  session: { blocks: readonly DayStep[]; held: HeldStart | null; nextPosition: number | null };
};

/** A new lesson needs an allowance to start; one already started or finished doesn't. */
function needsAdmission(block: DayStep): boolean {
  return block.kind === "learn" && block.status === "pending";
}

/**
 * The free lessons left, from three left, and the refusal once they're used up. Null for a learner
 * whose lessons have no cap to plan around.
 */
export function getLessonAllowance(today: Pick<TodayView, "allowance">) {
  return findShownAllowance({ allowance: today.allowance, kind: "lessonStart" });
}

/**
 * The positions of the blocks a learner can't start at the cap. Next skips them, so the next block
 * is one the learner can start, unless core holds it because nothing else can start: then it's
 * capped too.
 */
export function getCappedPositions(today: CapDay): ReadonlySet<number> {
  const allowance = getLessonAllowance(today);

  if (!allowance?.limit) {
    return new Set();
  }

  const { blocks, held, nextPosition } = today.session;

  return new Set(
    blocks.flatMap((block) =>
      !isFinished(block) &&
      needsAdmission(block) &&
      (block.position !== nextPosition || held !== null)
        ? [block.position]
        : [],
    ),
  );
}
