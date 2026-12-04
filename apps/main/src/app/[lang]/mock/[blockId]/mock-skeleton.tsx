import { QuestionSkeleton, TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";

export function MockSkeleton() {
  return (
    <TaskSkeleton
      actions={<Skeleton className="h-11 w-28 shrink-0 rounded-lg" />}
      aside={
        <>
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-36 w-full" />
        </>
      }
      menu
      progress
      title={<Skeleton className="h-6 w-24" />}
    >
      <div className="flex items-center gap-3">
        <Skeleton className="h-5.5 w-40 rounded-sm" />
        <Skeleton className="ml-auto h-3 w-16" />
      </div>
      <QuestionSkeleton options={5} />
    </TaskSkeleton>
  );
}
