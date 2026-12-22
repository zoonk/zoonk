import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";

export function ChallengeSkeleton() {
  return (
    <TaskSkeleton aside={<Skeleton className="h-24 w-full" />}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-5 w-5/6" />
      </div>
      <Skeleton className="h-3 w-1/2" />
    </TaskSkeleton>
  );
}
