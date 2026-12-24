import { Skeleton } from "@zoonk/ui/components/skeleton";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";

/** The claim before it's known whose page it is: the room of its title, its line and its field. */
export function ClaimRoom() {
  return (
    <StepScreen
      aria-hidden="true"
      line={<Skeleton as="span" className="h-lh w-64 max-w-full rounded-sm" />}
      title={<Skeleton as="span" className="h-lh w-4/5 rounded-lg" />}
    >
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3.5 w-32 rounded-sm" />
        <Skeleton className="h-control rounded-lg" />
      </div>
    </StepScreen>
  );
}
