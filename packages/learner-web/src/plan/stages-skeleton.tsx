import { StageRowsSkeleton } from "@zoonk/learn/stages/stage-rows-skeleton";
import { StagesBarSkeleton } from "@zoonk/learn/stages/stages-bar-skeleton";

const ROWS = 12;

export function StagesSkeleton() {
  return (
    <div aria-busy="true" className="flex w-full min-w-0 flex-col">
      <StagesBarSkeleton />

      <div className="max-w-column pt-2">
        <StageRowsSkeleton rows={ROWS} />
      </div>
    </div>
  );
}
