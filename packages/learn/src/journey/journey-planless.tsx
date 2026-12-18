"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { EnterLink } from "../_components/enter-button";
import { Page, PageSection } from "../_components/page";
import { type LineStop, StopsLine } from "../_components/stops-line";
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

/** A plan's lessons in order, still to come: what the Plan holds once setup is done. */
const COMING_STOPS: readonly LineStop[] = [
  { kind: "lesson", state: "later" },
  { kind: "lesson", state: "later" },
  { kind: "practice", state: "later" },
  { kind: "lesson", state: "later" },
];

/**
 * A goal still in setup: its name over the line its plan will fill, and the way back to setup.
 * Never an error, whether or not its build can be followed from here yet.
 */
function JourneyInSetup({
  continueHref,
  goalStatus,
  goalTitle,
}: {
  continueHref: string;
  goalStatus: GoalStatusControl;
  goalTitle: string;
}) {
  const t = useExtracted();

  return (
    <Page data-slot="journey-setup">
      <PlanlessHeader goalStatus={goalStatus} goalTitle={goalTitle} />

      <PageSection aria-labelledby={SETUP_TITLE_ID} className="max-w-xl gap-6">
        <div aria-hidden="true" className="flex h-20 max-w-sm items-center">
          <StopsLine label="" onward stops={COMING_STOPS} />
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight text-balance" id={SETUP_TITLE_ID}>
            {goalTitle}
          </h2>
          <p className="text-muted-foreground text-sm">
            {t("Your lessons show here once your plan is ready.")}
          </p>
        </div>
      </PageSection>

      {goalStatus.status === "paused" ? (
        <ResumeGoalBar
          activeGoals={goalStatus.activeGoals}
          limited={goalStatus.limited}
          onResume={() => goalStatus.onSetStatus("active")}
        />
      ) : (
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={continueHref}>{t("Continue setup")}</EnterLink>
          </BottomBarActions>
        </BottomBar>
      )}
    </Page>
  );
}

export function JourneySetup({
  stage,
  continueHref,
  goalStatus,
  goalTitle,
}: {
  stage: "setup" | "test" | "result";
  continueHref: string;
  goalStatus: GoalStatusControl;
  goalTitle: string;
}) {
  const t = useExtracted();
  const paused = goalStatus.status === "paused";
  const title = stage === "result" ? t("Your test result is ready") : t("Continue your test");

  if (stage === "setup") {
    return (
      <JourneyInSetup continueHref={continueHref} goalStatus={goalStatus} goalTitle={goalTitle} />
    );
  }

  return (
    <Page data-slot="journey-setup">
      <PlanlessHeader goalStatus={goalStatus} goalTitle={goalTitle} />

      <PageSection aria-labelledby={SETUP_TITLE_ID} className="max-w-xl items-start gap-2">
        <h2 className={SETUP_TITLE_CLASS} id={SETUP_TITLE_ID}>
          {paused ? t("This goal is paused") : title}
        </h2>
        {paused && (
          <p className="text-muted-foreground text-sm">
            {t("Nothing is planned until you resume it.")}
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
  useRefreshUntilShown({ refresh: onRefresh, status: run.status });

  return (
    <Page data-slot="journey-preparing">
      <PlanlessHeader goalStatus={goalStatus} goalTitle={goalTitle} />

      <section className="flex max-w-xl flex-col gap-8">
        <GenerationWait kind="curriculum" run={run} />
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
