import { getLearnerSession } from "@zoonk/core/users/get-session";
import {
  Page,
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { getExtracted } from "next-intl/server";
import { LearnNoGoal } from "../frame/learn-no-goal";
import { PlanGoalStart } from "./plan-goal-start";

export async function StagesNoGoal() {
  const t = await getExtracted();
  const session = await getLearnerSession();

  if (!session) {
    return (
      <LearnNoGoal
        bar={<LearnPageBar back={{ href: "/today" }} />}
        description={t("What you’ll study until your goal, and what it covers.")}
        next="/plan"
        title={t("All stages")}
      />
    );
  }

  return (
    <Page data-slot="stages-no-goal" className="gap-0">
      <LearnPageBar back={{ href: "/today" }} />
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{t("All stages")}</PageTitle>
          <PageSubtitle>
            {t("Tell us what you want to learn, and we’ll plan your lessons until you get there.")}
          </PageSubtitle>
        </PageHeaderContent>
      </PageHeader>

      <div className="max-w-column">
        <PlanGoalStart />
      </div>
    </Page>
  );
}
