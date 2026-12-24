import { Skeleton } from "@zoonk/ui/components/skeleton";

const USUAL_ROWS = 5;

export function ListSkeleton({ rows = USUAL_ROWS }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col">
      {Array.from({ length: rows }, (_, index) => (
        <div className="flex h-11 items-center gap-3" key={index}>
          <Skeleton className="size-4 rounded-sm" />
          <Skeleton className="h-4 w-48 rounded-sm" />
        </div>
      ))}
    </div>
  );
}
