import { Skeleton } from "@zoonk/ui/components/skeleton";

/** As many plain rows as the first screen of a table of settings. */
export function TableSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton className="h-11 w-full rounded-lg" key={index} />
      ))}
    </div>
  );
}
