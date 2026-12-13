import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { JourneyPageBar } from "@/components/learn/journey-page-bar";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNoGoal } from "../../../_components/learn-no-goal";
import { SubjectScreenClient } from "../subject-screen-client";

type Props = PageProps<"/[lang]/plan/[subject]">;

async function SubjectBody({ params }: Props) {
  const [{ subject: key }, goalId] = await Promise.all([params, getActiveGoalId()]);

  if (!goalId) {
    const t = await getExtracted();

    return (
      <>
        <title>{`${t("Plan")} | Zoonk`}</title>
        <LearnNoGoal
          bar={<JourneyPageBar />}
          description={t("What you'll study until your goal, and what it covers.")}
          next={`/plan/${key}`}
          title={t("Plan")}
        />
      </>
    );
  }

  return <SubjectScreenClient subjectKey={decodeURIComponent(key)} />;
}

export default function SubjectPage(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <SubjectBody {...props} />
    </Suspense>
  );
}
