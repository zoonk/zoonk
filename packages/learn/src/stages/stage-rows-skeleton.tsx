import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * A plan's line and its places; what they're called comes with the plan. The last `runs` of them are
 * long places, where several stages are about one thing.
 */
export function StageRowsSkeleton({ rows, runs = 0 }: { rows: number; runs?: number }) {
  return (
    <div className="relative flex flex-col">
      <span className="bg-surface-3 absolute inset-s-[calc(--spacing(4.5)-1.5px)] top-7 bottom-0 w-[3px]" />
      {Array.from({ length: rows }, (_, index) => {
        const isRun = index >= rows - runs;

        return (
          <div className="relative flex min-h-14 items-center gap-4" key={index}>
            <span className={cn("bg-background rounded-full", isRun && "my-2.5")}>
              <Skeleton className={cn("w-9 rounded-full", isRun ? "h-18" : "h-9")} />
            </span>
            <Skeleton className="h-3.5 w-2/5 rounded-md" />
          </div>
        );
      })}
    </div>
  );
}
