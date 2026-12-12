import { Skeleton } from "@zoonk/ui/components/skeleton";

export function LessonSkeleton() {
  return (
    <>
      <Skeleton className="h-7 w-3/4" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-5/6" />
        <Skeleton className="h-5 w-2/3" />
      </div>
    </>
  );
}
