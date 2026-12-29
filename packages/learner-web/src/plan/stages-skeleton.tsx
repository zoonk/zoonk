import { StagesBarSkeleton } from "@zoonk/learn/stages/stages-bar-skeleton";
import { Skeleton } from "@zoonk/ui/components/skeleton";

const ROWS = 12;

/** The line and its places; what they're called comes with the plan. */
export function StagesSkeleton() {
  return (
    <div aria-busy="true" className="flex w-full min-w-0 flex-col">
      <StagesBarSkeleton />

      <div className="max-w-column relative flex flex-col pt-2">
        <span className="bg-surface-3 absolute inset-y-2 inset-s-[calc(--spacing(4.5)-1.5px)] w-[3px]" />
        {Array.from({ length: ROWS }, (_, index) => (
          <div className="relative flex min-h-14 items-center gap-4" key={index}>
            <span className="bg-background rounded-full">
              <Skeleton className="size-9 rounded-full" />
            </span>
            <Skeleton className="h-3.5 w-2/5 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}
