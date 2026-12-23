import { LessonSkeleton } from "@zoonk/learn/_components/lesson-skeleton";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";

export function LessonPlayerSkeleton() {
  return (
    <TaskSkeleton aside menu="lesson" progress title={<Skeleton className="h-4 w-40" />}>
      <LessonSkeleton />
    </TaskSkeleton>
  );
}
