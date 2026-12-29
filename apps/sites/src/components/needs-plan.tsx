import { hasSessionCookie } from "@zoonk/auth/cookies";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { cookies } from "next/headers";
import { Suspense } from "react";

/** A cookie with no session behind it is someone whose session ended: the page says so itself. */
async function hasSessionEnded(): Promise<boolean> {
  const jar = await cookies();
  return !(await getLearnerSession()) && (hasSessionCookie(jar) || jar.has(SITE_COOKIE));
}

async function PlanOnly({ children }: { children: React.ReactNode }) {
  const [goalId, ended] = await Promise.all([getActiveGoalId(), hasSessionEnded()]);

  if (!goalId && !ended) {
    redirect({ href: "/start", locale: await getAppLocale() });
  }

  return children;
}

/**
 * Learn, All stages and the buddy are about a plan with this company. Someone without one gets the
 * company's own question instead, since a plan here always starts from it.
 */
export function NeedsPlan({
  children,
  fallback = null,
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <PlanOnly>{children}</PlanOnly>
    </Suspense>
  );
}
