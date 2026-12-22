"use client";

import {
  type CourseStartOutcome,
  startCourseAction,
} from "@/app/[lang]/(app)/(onboarding)/start/course-start-actions";
import { useOnboardingNavigation } from "@/app/[lang]/(app)/(onboarding)/start/use-onboarding-navigation";
import { useKeepVisitorFrame } from "@/components/learner/learner-seed-provider";
import { getCourseStartHref } from "@/lib/goals/goal-start-hrefs";
import { type OnboardingOwnLevel } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { received, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { ensureGuestSession } from "@zoonk/learner-web/lib/guest/ensure-guest-session";
import { answerHere, openingAsGuest } from "@zoonk/learner-web/lib/session/tap-answer";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useState, useTransition } from "react";

export type CourseStartFailure = Exclude<CourseStartOutcome, { status: "started" }>;

/**
 * A whole course asks the learner's level on its start page first, so a tap without one creates
 * nothing: leaving that question leaves no goal and no plan being written.
 */
export function useCourseStart({
  chapterId,
  courseId,
  initialFailure = null,
}: {
  chapterId?: string | null;
  courseId: string;
  initialFailure?: CourseStartFailure | null;
}) {
  const locale = useAppLocale();
  const router = useRouter();
  const navigation = useOnboardingNavigation();
  const playMissionDone = usePlayMissionDone();
  const keepVisitor = useKeepVisitorFrame();
  const [failure, setFailure] = useState<CourseStartFailure | null>(initialFailure);
  const [pending, startTransition] = useTransition();

  const run = (level?: OnboardingOwnLevel | null) =>
    startTransition(async () => {
      setFailure(null);

      if (!chapterId && level === undefined) {
        router.push(getCourseStartHref({ courseId }));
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
        opens ? navigation.toGoal(goalId, opens) : router.push("/today"),
      );
    });

  return {
    failure: useLiveLimit(failure),
    pending,
    start: () => run(),
    startWithLevel: (level: OnboardingOwnLevel | null) => run(level),
  };
}
