"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { GenerationTimelineDescription } from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { EnterLink } from "../_components/enter-button";
import { Page, PageSection } from "../_components/page";
import { type GenerationRun } from "../generation/generation-run";
import { GenerationWait } from "../generation/generation-wait";
import { useRefreshUntilShown } from "../generation/use-refresh-until-shown";
import { GoalMenuDialogs, type GoalStatusControl, useGoalMenu } from "./goal-actions";
import { GoalOnlyMenu } from "./journey-menu";
import { PlanHeader } from "./plan-header";
import { ResumeGoalBar } from "./resume-goal-bar";

function PlanlessHeader({
  goalStatus,
  goalTitle,
}: {
  goalStatus: GoalStatusControl;
  goalTitle: string;
}) {
  const goalMenu = useGoalMenu(goalStatus);

  return (
    <>
      <PlanHeader>
        <GoalOnlyMenu goal={goalMenu} />
      </PlanHeader>

      <GoalMenuDialogs goalTitle={goalTitle} menu={goalMenu} />
    </>
  );
}

const SETUP_TITLE_ID = "journey-setup-title";
const SETUP_TITLE_CLASS = "text-reading font-medium";

export function JourneySetup({
  stage,
  continueHref,
  goalStatus,
  goalTitle,
}: {
  stage?: "setup" | "test" | "result";
  continueHref: string;
  goalStatus: GoalStatusControl;
  goalTitle: string;
}) {
  const t = useExtracted();
  const paused = goalStatus.status === "paused";
  const test = !paused && (stage === "test" || stage === "result");
  const heading = paused ? t("This goal is paused") : t("Your plan comes after a few questions");

  const body = paused
    ? t("Nothing is planned until you resume it.")
    : t("Answer them and we'll plan your lessons until you reach your goal.");

  const title = stage === "result" ? t("Your test result is ready") : t("Continue your test");

  return (
    <Page data-slot="journey-setup">
      <PlanlessHeader goalStatus={goalStatus} goalTitle={goalTitle} />

      <PageSection aria-labelledby={SETUP_TITLE_ID} className="max-w-xl items-start gap-2">
        <h2 className={SETUP_TITLE_CLASS} id={SETUP_TITLE_ID}>
          {test ? title : heading}
        </h2>
        {(!test || stage !== "result") && (
          <p className="text-muted-foreground text-sm">
            {test ? t("Your answers are saved.") : body}
          </p>
        )}
      </PageSection>

      {paused ? (
        <ResumeGoalBar
          activeGoals={goalStatus.activeGoals}
          limited={goalStatus.limited}
          onResume={() => goalStatus.onSetStatus("active")}
        />
      ) : (
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={continueHref}>
              {stage === "result" ? t("See your result") : t("Continue")}
            </EnterLink>
          </BottomBarActions>
        </BottomBar>
      )}
    </Page>
  );
}

export function JourneyBuilding({
  goalStatus,
  goalTitle,
  onRefresh,
  run,
}: {
  goalStatus: GoalStatusControl;
  goalTitle: string;
  onRefresh: () => void;
  run: GenerationRun;
}) {
  const t = useExtracted();

  useRefreshUntilShown({ refresh: onRefresh, status: run.status });

  return (
    <Page data-slot="journey-preparing">
      <PlanlessHeader goalStatus={goalStatus} goalTitle={goalTitle} />

      <section className="flex max-w-xl flex-col gap-8">
        <GenerationWait kind="curriculum" run={run}>
          <GenerationTimelineDescription>
            {t("It usually takes a minute or two. Your plan opens here as soon as it's ready.")}
          </GenerationTimelineDescription>
        </GenerationWait>
      </section>

      {goalStatus.status === "paused" && (
        <ResumeGoalBar
          activeGoals={goalStatus.activeGoals}
          limited={goalStatus.limited}
          onResume={() => goalStatus.onSetStatus("active")}
        />
      )}
    </Page>
  );
}
