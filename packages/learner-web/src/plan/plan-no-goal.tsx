import { getLearnerSession } from "@zoonk/core/users/get-session";
import {
  Page,
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { LearnNoGoal } from "../frame/learn-no-goal";
import { NoPlanMore } from "./no-plan-more";
import { PlanGoalStart } from "./plan-goal-start";

export async function PlanNoGoal() {
  const t = await getExtracted();
  const session = await getLearnerSession();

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

      <NoPlanMore />
    </Page>
  );
}
