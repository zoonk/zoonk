import { NeedsPlan } from "@/components/needs-plan";
import { PracticePage, PracticeSkeleton } from "@zoonk/learner-web/practice/practice-page";

export { getPracticeMetadata as generateMetadata } from "@zoonk/learner-web/practice/practice-page";

export default function Practice() {
  return (
    <NeedsPlan fallback={<PracticeSkeleton />}>
      <PracticePage />
    </NeedsPlan>
  );
}
