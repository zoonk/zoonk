"use client";

import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { Link } from "@/i18n/navigation";
import { type LessonFit } from "@zoonk/core/view-models/onboarding/get-lesson-fit";
import { TASK_WRAPPING_ACTION_CLASS } from "@zoonk/learn/_components/task-layout";
import { GuestLessonFit, GuestSignUpLink } from "@zoonk/learn/onboarding/guest-lesson-ending";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type ComponentProps, type ReactNode, useMemo } from "react";
import { GuestPlanStart } from "./guest-plan-start";
import { LessonPlayerClient } from "./lesson-player-client";

type EndingSlots = NonNullable<ComponentProps<typeof LessonPlayerClient>["endingSlots"]>;

function createGuestEnding({
  fit,
  goal,
  other,
}: {
  fit: LessonFit | null;
  goal: string;
  other: ReactNode;
}): EndingSlots {
  const start = fit?.course
    ? { chapterId: fit.course.startChapterId, courseId: fit.course.id }
    : null;

  return {
    completionActions: ({ back }) => (
      <GuestPlanStart back={back} goal={goal} other={other} start={start} />
    ),
    completionDetails: () => fit && <GuestLessonFit fit={fit} />,
  };
}

function LearnElseLink() {
  const t = useExtracted();

  return (
    <Link
      className={cn(buttonVariants({ size: "xl", variant: "outline" }), TASK_WRAPPING_ACTION_CLASS)}
      href="/start"
    >
      {t("Learn something else")}
    </Link>
  );
}

/**
 * A lesson played with no plan behind it, from a public page or where a goal is typed (`tried`): it
 * ends with the course it's part of and a plan of their own to build.
 */
export function GuestLessonPlayer({
  fit,
  tried,
  ...props
}: Omit<ComponentProps<typeof LessonPlayerClient>, "endingSlots"> & {
  fit: LessonFit | null;
  tried: boolean;
}) {
  const goal = fit?.course?.title ?? props.lesson.title;
  // Back on this page the finished lesson would start over, as if nothing had been saved.
  const signUpHref = useSignUpHref("/today");

  const endingSlots = useMemo(
    () =>
      createGuestEnding({
        fit,
        goal,
        other: tried ? <LearnElseLink /> : <GuestSignUpLink signUpHref={signUpHref} />,
      }),
    [fit, goal, signUpHref, tried],
  );

  return <LessonPlayerClient {...props} endingSlots={endingSlots} />;
}
