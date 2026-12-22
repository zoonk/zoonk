import { getSession } from "@zoonk/core/users/get-session";
import {
  Page,
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { MoreSection } from "@zoonk/learn/journey/plan-sections";
import { LearnNoGoal } from "@zoonk/learner-web/frame/learn-no-goal";
import { getExtracted } from "next-intl/server";
import { PlanGoalStart } from "./plan-goal-start";

/** On a phone, the way to Mind maps, which every learner has, with or without a plan. */
const NO_PLAN_LINKS = { exam: null, lessons: null, mindMaps: "/mind-maps", mocks: null };

export async function PlanNoGoal() {
  const t = await getExtracted();
  const session = await getSession();

  if (!session) {
    return (
      <LearnNoGoal
        description={t("What you’ll study until your goal, and what it covers.")}
        next="/plan"
        title={t("Plan")}
      />
    );
  }

  return (
    <Page data-slot="journey-no-goal">
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{t("Plan")}</PageTitle>
          <PageSubtitle>
            {t("Tell us what you want to learn, and we’ll plan your lessons until you get there.")}
          </PageSubtitle>
        </PageHeaderContent>
      </PageHeader>

      <div className="max-w-column">
        <PlanGoalStart />
      </div>

      <MoreSection hasChildren={false} links={NO_PLAN_LINKS} />
    </Page>
  );
}
