"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type GoalError, useGoalLimitError } from "@zoonk/learn/onboarding/goal-errors";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { usePathname, useRouter } from "../i18n/navigation";
import { getLoginPath } from "../lib/auth/login-href";
import { ensureGuestSession } from "../lib/guest/ensure-guest-session";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { startAcademyCourseAction } from "./academy-course-actions";
import { getConsentPath } from "./consent-path";
import { type PlanOutcome } from "./plan-outcome";

const FAILED = { status: "failed" } as const;

/** A visitor becomes a guest first, so the plan is theirs and moves to their account. */
async function startCourse(
  input: Parameters<typeof startAcademyCourseAction>[0],
): Promise<PlanOutcome> {
  const guest = await ensureGuestSession();

  if (guest.status !== "ready") {
    return FAILED;
  }

  return startAcademyCourseAction(input);
}

/** `next` is the page that logging in or giving consent comes back to. */
export function useSettlePlan({
  leave,
  next,
  setError,
}: {
  leave: ReturnType<typeof useLeavePage>["leave"];
  next: string;
  setError: (error: GoalError) => void;
}): (outcome: PlanOutcome) => void {
  const t = useExtracted();
  const locale = useAppLocale();
  const router = useRouter();
  const limitError = useGoalLimitError();

  return (outcome) => {
    switch (outcome.status) {
      case "started":
        router.push("/today");
        return;
      case "consentNeeded":
        leave(getConsentPath({ companySlug: outcome.companySlug, locale, next }));
        return;
      case "gone":
        router.refresh();
        return;
      case "loginNeeded":
        leave(getLoginPath({ locale, next }));
        return;
      case "failed":
        setError({ message: t("We couldn’t start your plan. Try again."), needsAccount: false });
        return;
      case "limitReached":
        setError(limitError(outcome));
        return;
      default:
        outcome satisfies never;
    }
  };
}

/**
 * Starts a course on a company's page, then opens Today on it. A course the
 * company took away meanwhile reads the page again, which shows what's there now.
 */
export function useStartAcademyCourse({
  companySlug,
  courseId,
}: {
  companySlug: string;
  courseId: string;
}): { busy: boolean; error: GoalError | null; start: () => void } {
  const locale = useAppLocale();
  const pathname = usePathname();
  const [error, setError] = useState<GoalError | null>(null);
  const [asking, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();
  const settlePlan = useSettlePlan({ leave, next: pathname, setError });

  const start = () =>
    startTransition(async () => {
      setError(null);

      const { data } = await safeAsync(() =>
        noteAppWrite(
          startCourse({ companySlug, courseId, language: locale, timeZone: getLocalTimeZone() }),
        ),
      );

      settlePlan(data ?? FAILED);
    });

  return { busy: asking || leaving, error, start };
}
