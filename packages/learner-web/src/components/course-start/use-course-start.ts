"use client";

import { type StatedLevel } from "@zoonk/core/learner/placement/placement-contract";
import { received, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useState, useTransition } from "react";
import { useRouter } from "../../i18n/navigation";
import { getCourseStartHref } from "../../lib/goals/goal-start-hrefs";
import { ensureGuestSession } from "../../lib/guest/ensure-guest-session";
import { answerHere, openingAsGuest } from "../../lib/session/tap-answer";
import { type CourseStartOutcome, startCourseAction } from "../../onboarding/course-start-actions";
import { useOnboardingNavigation } from "../../onboarding/use-onboarding-navigation";
import { useKeepVisitorFrame } from "../learner/learner-seed-provider";

export type CourseStartFailure = Exclude<CourseStartOutcome, { status: "started" }>;

/**
 * A whole course asks the learner's level on its start page first, so a tap without one creates
 * nothing: leaving that question leaves no goal and no plan being written.
 */
export function useCourseStart({
  chapterId,
  courseId,
  initialFailure = null,
  job,
}: {
  chapterId?: string | null;
  courseId: string;
  initialFailure?: CourseStartFailure | null;
  /** One of the exam's jobs, phases or papers, by name. */
  job?: string | null;
}) {
  const locale = useAppLocale();
  const router = useRouter();
  const navigation = useOnboardingNavigation();
  const playMissionDone = usePlayMissionDone();
  const keepVisitor = useKeepVisitorFrame();
  const [failure, setFailure] = useState<CourseStartFailure | null>(initialFailure);
  const [pending, startTransition] = useTransition();

  const run = (level?: StatedLevel | null) =>
    startTransition(async () => {
      setFailure(null);

      if (!chapterId && level === undefined) {
        router.push(getCourseStartHref({ courseId, job }));
        return;
      }

      keepVisitor();
      const signIn = ensureGuestSession();

      const start = async () => {
        const guest = await signIn;

        return guest.status === "ready"
          ? startCourseAction({
              chapterId,
              courseId,
              job: job ?? undefined,
              language: locale,
              level,
              timeZone: getLocalTimeZone(),
            })
          : null;
      };

      const { data } = await safeAsync(() => answerHere(start(), openingAsGuest(signIn)));
      const started = data ?? "failed";

      if (started === "left") {
        return;
      }

      const outcome: CourseStartOutcome = (started === "failed" ? null : started.answer) ?? {
        status: "failed",
      };

      if (outcome.status !== "started") {
        setFailure(outcome.status === "limitReached" ? received(outcome) : outcome);
        return;
      }

      const { goalId, onboardingMissions, opens } = outcome;

      playMissionDone(onboardingMissions, () =>
        opens ? navigation.toGoal(goalId, opens) : router.push("/learn"),
      );
    });

  return {
    failure: useLiveLimit(failure),
    pending,
    start: () => run(),
    startWithLevel: (level: StatedLevel | null) => run(level),
  };
}
