import { Skeleton } from "@zoonk/ui/components/skeleton";

const PEOPLE = 9;

export function PeopleSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-x-10 gap-y-1 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: PEOPLE }, (_, index) => (
        <div className="flex h-15 items-center gap-3.5" key={index}>
          <Skeleton className="size-11 rounded-full" />
          <span className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-32 rounded-sm" />
            <Skeleton className="h-2.5 w-20 rounded-sm" />
          </span>
        </div>
      ))}
    </div>
  );
}
