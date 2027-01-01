import { StepPage } from "@/components/setup/step-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";

/** Before we know whether this device has a class: a title's room and nothing that could be wrong. */
export function NumbersSkeleton() {
  return (
    <StepPage
      picture={null}
      title={<Skeleton as="span" className="block h-9 w-64 max-w-full rounded-md" />}
    />
  );
}
