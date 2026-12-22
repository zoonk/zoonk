import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getSession } from "@zoonk/core/users/get-session";
import { DetailSkeleton } from "@zoonk/learner-web/components/learn/detail-skeleton";
import { JourneyPageBar } from "@zoonk/learner-web/components/learn/journey-page-bar";
import { LearnNoGoal } from "@zoonk/learner-web/frame/learn-no-goal";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { SubjectScreenClient } from "./subject-screen-client";

type Props = PageProps<"/[lang]/plan/[subject]">;

async function SubjectBody({ params }: Props) {
  const goalId = await getActiveGoalId();

  if (!goalId) {
    const [{ subject: key }, t, session] = await Promise.all([
      params,
      getExtracted(),
      getSession(),
    ]);

    return (
      <>
        <title>{`${t("Plan")} | Zoonk`}</title>
        <LearnNoGoal
          bar={<JourneyPageBar root={Boolean(session)} />}
          description={t("What you’ll study until your goal, and what it covers.")}
          next={`/plan/${key}`}
          title={t("Plan")}
        />
      </>
    );
  }

  return <SubjectScreenClient />;
}

export function SubjectPage(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <SubjectBody {...props} />
    </Suspense>
  );
}
