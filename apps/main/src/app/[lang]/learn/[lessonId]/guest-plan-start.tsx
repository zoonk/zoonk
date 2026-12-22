"use client";

import { CourseStartFailureNote } from "@/components/course-start/course-start-failure";
import { useCourseStart } from "@/components/course-start/use-course-start";
import { getGoalStartHref } from "@/lib/goals/goal-start-hrefs";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";

type CourseStart = { chapterId: string | null; courseId: string };

type GuestPlanActions = { back: ReactNode; other: ReactNode };

function StartCoursePlan({ back, other, start }: GuestPlanActions & { start: CourseStart }) {
  const t = useExtracted();
  const { failure, pending, start: startCourse } = useCourseStart(start);

  return (
    <TaskActionBar
      note={
        failure && (
          <CourseStartFailureNote
            actionClassName={buttonVariants({ size: "sm", variant: "outline" })}
            failure={failure}
            onRetry={startCourse}
            secondaryActionClassName={buttonVariants({ size: "sm", variant: "outline" })}
          />
        )
      }
    >
      <TaskActions back={back} secondary={other}>
        <EnterButton busy={pending} onClick={startCourse}>
          {t("Build my plan")}
        </EnterButton>
      </TaskActions>

      {pending && (
        <span className="sr-only" role="status">
          {t("Starting your plan…")}
        </span>
      )}
    </TaskActionBar>
  );
}

/** A visitor's lesson end: `other`, then "Build my plan", in the screen's bar. */
export function GuestPlanStart({
  back,
  goal,
  other,
  start,
}: GuestPlanActions & { goal: string; start: CourseStart | null }) {
  const t = useExtracted();

  if (start) {
    return <StartCoursePlan back={back} other={other} start={start} />;
  }

  return (
    <TaskActionBar>
      <TaskActions back={back} secondary={other}>
        <EnterLink href={getGoalStartHref(goal)} link={Link}>
          {t("Build my plan")}
        </EnterLink>
      </TaskActions>
    </TaskActionBar>
  );
}
