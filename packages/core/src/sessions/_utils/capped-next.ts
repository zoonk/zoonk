import "server-only";
import { type Allowance, getReachedCap } from "../../entitlements/contract";
import { getAllowance } from "../../entitlements/get-allowance";
import { type HeldStart, getNextHold } from "../completion-queue-contract";
import { type DayView } from "../day-view";
import { selectNextStudyBlock } from "./select-next-study-block";

/**
 * At a lesson cap the day goes on with the first stop that needs no new lesson, and when none is
 * left the cap holds the next one (`held`). `only` asks about the one stop a learner opened by name.
 */
export async function withCappedNext<View extends DayView>({
  allowance: knownAllowance,
  only,
  userId,
  view,
}: {
  allowance?: Allowance | null;
  only?: View["blocks"][number];
  userId: string;
  view: View;
}): Promise<{ held: HeldStart | null; view: View }> {
  if (view.nextPosition === null) {
    return { held: null, view };
  }

  const allowance = knownAllowance === undefined ? await getAllowance() : knownAllowance;

  if (!allowance || !getReachedCap({ allowance, kind: "lessonStart" })) {
    return { held: null, view };
  }

  const next = await selectNextStudyBlock({
    allowance,
    blocks: only ? [only] : view.blocks,
    userId,
  });

  const held = getNextHold(next?.availability);

  if (!next || only || next.block.position === view.nextPosition) {
    return { held, view: only ? view : { ...view, held } };
  }

  const { position } = next.block;

  return {
    held,
    view: {
      ...view,
      held,
      nextPosition: position,
      ...("nextBlockId" in view && {
        nextBlockId: view.blocks.find((block) => block.position === position)?.id ?? null,
      }),
    },
  };
}
