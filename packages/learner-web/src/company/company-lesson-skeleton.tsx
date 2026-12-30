import { Skeleton } from "@zoonk/ui/components/skeleton";

/** A company's lesson before its first screen: the way out, its picture, its line and the way on. */
export function CompanyLessonSkeleton() {
  return (
    <div aria-hidden="true" className="bg-background flex h-dvh flex-col">
      <div className="flex h-13 items-center justify-center px-4">
        <Skeleton className="h-1 w-[min(58vw,22rem)] rounded-xs" />
      </div>
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 pt-4">
        <Skeleton className="aspect-3/2 w-full rounded-xl" />
        <Skeleton className="h-5 w-full rounded-sm" />
        <Skeleton className="h-5 w-3/5 rounded-sm" />
      </div>
      <div className="mx-auto w-full max-w-2xl p-4">
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    </div>
  );
}
