import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { DetailSkeleton } from "../components/learn/detail-skeleton";
import { SiteTitle } from "../components/learn/site-title";
import { StagesPageBar } from "../components/learn/stages-page-bar";
import { LearnNoGoal } from "../frame/learn-no-goal";
import { type RouteProps } from "../i18n/route-props";
import { SubjectScreenClient } from "./subject-screen-client";

type Props = Pick<RouteProps<"subject">, "params">;

async function SubjectBody({ params }: Props) {
  const goalId = await getActiveGoalId();

  if (!goalId) {
    const [{ subject: key }, t, session] = await Promise.all([
      params,
      getExtracted(),
      getLearnerSession(),
    ]);

    return (
      <>
        <SiteTitle>{t("All stages")}</SiteTitle>
        <LearnNoGoal
          bar={<StagesPageBar root={Boolean(session)} />}
          description={t("What you’ll study until your goal, and what it covers.")}
          next={`/plan/${key}`}
          title={t("All stages")}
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
