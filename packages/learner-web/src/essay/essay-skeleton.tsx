import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";

export function EssaySkeleton() {
  return (
    <TaskSkeleton menu title={<Skeleton className="h-4 w-40" />}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-5/6" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-32 w-full" />
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-24 w-full" />
      </div>
    </TaskSkeleton>
  );
}
