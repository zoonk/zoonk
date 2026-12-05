import { QuestionSkeleton, TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";

export function CheckpointSkeleton() {
  return (
    <TaskSkeleton
      aside={
        <>
          <Skeleton className="size-26 rounded-full" />
          <Skeleton className="h-2 w-full rounded-xs" />
          <Skeleton className="h-3 w-3/4" />
        </>
      }
      progress
      title={<Skeleton className="h-4 w-28" />}
    >
      <QuestionSkeleton />
    </TaskSkeleton>
  );
}
