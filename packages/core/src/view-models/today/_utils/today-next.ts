import "server-only";
import { type Allowance, getReachedCap } from "../../../entitlements/contract";
import { selectNextStudyBlock } from "../../../sessions/_utils/select-next-study-block";
import { type DayView } from "../../../sessions/day-view";

export async function withTodayNext({
  allowance,
  userId,
  view,
}: {
  allowance: Allowance | null;
  userId: string;
  view: DayView;
}): Promise<DayView> {
  const next =
    view.nextPosition !== null && allowance && getReachedCap({ allowance, kind: "lessonStart" })
      ? await selectNextStudyBlock({ allowance, blocks: view.blocks, userId })
      : null;

  if (!next || next.block.position === view.nextPosition) {
    return view;
  }

  const { position } = next.block;

  return {
    ...view,
    nextPosition: position,
    ...("nextBlockId" in view && {
      nextBlockId: view.blocks.find((block) => block.position === position)?.id ?? null,
    }),
  };
}
