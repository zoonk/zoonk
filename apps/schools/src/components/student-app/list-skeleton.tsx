import { Skeleton } from "@zoonk/ui/components/skeleton";

const ROWS = 5;

export function ListSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6 pt-1">
      {Array.from({ length: ROWS }, (_, index) => (
        <div className="flex items-center gap-3" key={index}>
          <Skeleton className="size-4 rounded-sm" />
          <Skeleton className="h-4 w-48 rounded-sm" />
        </div>
      ))}
    </div>
  );
}
