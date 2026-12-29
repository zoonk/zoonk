import { NeedsPlan } from "@/components/needs-plan";
import { StagesPage } from "@zoonk/learner-web/plan/stages-page";
import { StagesSkeleton } from "@zoonk/learner-web/plan/stages-skeleton";

export { getStagesMetadata as generateMetadata } from "@zoonk/learner-web/plan/stages-page";

export default function Plan(props: PageProps<"/[host]/[lang]/plan">) {
  return (
    <NeedsPlan fallback={<StagesSkeleton />}>
      <StagesPage {...props} />
    </NeedsPlan>
  );
}
