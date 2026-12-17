"use client";

import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSectionLabel } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { MapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLessonPlayerConfig } from "../lesson-player-context";

type PlanReveal = NonNullable<LibraryLessonCompletion["planReveal"]>;

/** The plan the goal's first lesson leads to, while it's still being built. */
export function LessonCompletionPlan({ reveal }: { reveal: PlanReveal }) {
  const t = useExtracted();

  return (
    <section className="flex flex-col gap-2" data-slot="lesson-completion-plan">
      <PageSectionLabel>{t("What’s next")}</PageSectionLabel>

      <ListGroup>
        <ListRow>
          <ListRowLeading>
            <ListRowIcon>{reveal.planReady ? <DoneMark /> : <MapIcon />}</ListRowIcon>
          </ListRowLeading>

          <ListRowContent>
            <ListRowTitle>
              {reveal.planReady ? t("Your plan is ready") : t("Building your plan")}
            </ListRowTitle>
            <ListRowDescription>{reveal.goalTitle}</ListRowDescription>
          </ListRowContent>
        </ListRow>
      </ListGroup>
    </section>
  );
}

export function SeePlanLink({ reveal }: { reveal: PlanReveal }) {
  const t = useExtracted();
  const { linkComponent: LinkComponent, routes } = useLessonPlayerConfig();

  return (
    <EnterLink href={routes.seePlan(reveal.goalId)} link={LinkComponent}>
      <TaskActionLabel>{t("See plan")}</TaskActionLabel>
    </EnterLink>
  );
}

export function SeePlanAction({ reveal }: { reveal: PlanReveal }) {
  return (
    <TaskActionBar>
      <TaskActions>
        <SeePlanLink reveal={reveal} />
      </TaskActions>
    </TaskActionBar>
  );
}
