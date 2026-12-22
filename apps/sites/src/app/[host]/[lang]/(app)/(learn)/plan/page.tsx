import { NeedsPlan } from "@/components/needs-plan";
import { JourneyPage } from "@zoonk/learner-web/plan/plan-page";
import { PlanSkeleton } from "@zoonk/learner-web/plan/plan-skeleton";

export { getJourneyMetadata as generateMetadata } from "@zoonk/learner-web/plan/plan-page";

export default function Plan(props: PageProps<"/[host]/[lang]/plan">) {
  return (
    <NeedsPlan fallback={<PlanSkeleton />}>
      <JourneyPage {...props} />
    </NeedsPlan>
  );
}
