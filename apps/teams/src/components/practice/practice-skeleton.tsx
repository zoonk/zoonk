import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PracticeStage, StageMiddle } from "./practice-stage";

const FACE = 168;

/** Somebody is on their way: the ground and the place of their face, as the page before a practice has them. */
export function PracticeSkeleton() {
  return (
    <PracticeStage>
      <TaskFrame exitHref={MY_COMPANY_PATH}>
        <StageMiddle className="w-full gap-6">
          <Skeleton className="rounded-full" style={{ height: FACE, width: FACE }} />
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-5 w-4/5 max-w-sm" />
        </StageMiddle>
      </TaskFrame>
    </PracticeStage>
  );
}
