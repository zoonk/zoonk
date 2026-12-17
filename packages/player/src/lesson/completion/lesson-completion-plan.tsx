"use client";

import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { useExtracted } from "next-intl";
import { useLessonPlayerConfig } from "../lesson-player-context";

type PlanReveal = NonNullable<LibraryLessonCompletion["planReveal"]>;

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
