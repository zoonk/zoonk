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
  const t = useExtracted();
  const locale = useAppLocale();
  const pathname = usePathname();
  const router = useRouter();
  const limitError = useGoalLimitError();
  const [error, setError] = useState<GoalError | null>(null);
  const [asking, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();

  const start = () =>
    startTransition(async () => {
      setError(null);

      const { data } = await safeAsync(() =>
        noteAppWrite(
          startCourse({ companySlug, courseId, language: locale, timeZone: getLocalTimeZone() }),
        ),
      );

      const outcome = data ?? FAILED;

      switch (outcome.status) {
        case "started":
          router.push("/today");
          return;
        case "consentNeeded":
          leave(getConsentPath({ companySlug: outcome.companySlug, locale, next: pathname }));
          return;
        case "gone":
          router.refresh();
          return;
        case "loginNeeded":
          leave(getLoginPath({ locale, next: pathname }));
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
    });

  return { busy: asking || leaving, error, start };
}
