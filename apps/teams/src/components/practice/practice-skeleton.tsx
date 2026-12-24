import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Skeleton } from "@zoonk/ui/components/skeleton";

export function PracticeSkeleton() {
  return (
    <TaskFrame exitHref={MY_COMPANY_PATH}>
      <Skeleton className="h-8 w-3/5" />
      <Skeleton className="h-5 w-4/5" />
      <Skeleton className="h-5 w-1/2" />
    </TaskFrame>
  );
}
