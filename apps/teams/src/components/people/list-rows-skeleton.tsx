import { Skeleton } from "@zoonk/ui/components/skeleton";

const ROWS = 6;

/** The room of a list of people or settings while it's read. */
export function ListRowsSkeleton({ face = true }: { face?: boolean }) {
  return (
    <div aria-hidden="true" className="divided-rows flex flex-col">
      {Array.from({ length: ROWS }, (_, index) => (
        <div className="flex h-14 items-center gap-3" key={index}>
          <Skeleton className={face ? "size-8 rounded-full" : "size-4 rounded-sm"} />
          <Skeleton className="h-3.5 w-36 rounded-sm" />
        </div>
      ))}
    </div>
  );
}
