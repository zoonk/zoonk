"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { received, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import {
  CourseStartBlockedAction,
  CourseStartFailureNote,
} from "@zoonk/learner-web/components/course-start/course-start-failure";
import { isStartBlocked } from "@zoonk/learner-web/components/course-start/course-start-remedy";
import { useKeepVisitorFrame } from "@zoonk/learner-web/components/learner/learner-seed-provider";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { LOCALE_FIELD, getGoalSetupHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { type PlanLinkStart } from "@zoonk/learner-web/lib/goals/start-plan-link-goal";
import {
  type GuestSession,
  ensureGuestSession,
} from "@zoonk/learner-web/lib/guest/ensure-guest-session";
import { answerHere, openingAsGuest } from "@zoonk/learner-web/lib/session/tap-answer";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useActionState, useRef } from "react";
import { PLAN_LINK_ACTIONS_CLASS, PlanLinkStartBar } from "./plan-link-start-bar";

type StartAction = (formData: FormData) => Promise<PlanLinkStart>;

async function startAsLearner({
  action,
  formData,
  signIn,
}: {
  action: StartAction;
  formData: FormData;
  signIn: Promise<GuestSession>;
}): Promise<PlanLinkStart> {
  const guest = await signIn;

  if (guest.status !== "ready") {
    return { status: "failed" };
  }

  const result = await action(formData);
  return result.status === "limitReached" ? received(result) : result;
}

/**
 * A visitor becomes a guest first, then everyone gets their own goal from the plan at once: what it's
 * about is already known, so the next screen is the first question that shapes it. `note` says what
 * starting gives, until a limit's own words take its place. A start that would be refused again (the
 * goal limit, a guest's one goal) also gives its button to the limit's way on.
 */
export function StartPlanForm({ action, note }: { action: StartAction; note?: string }) {
  const t = useExtracted();
  const form = useRef<HTMLFormElement>(null);

  const router = useRouter();
  const locale = useAppLocale();
  const keepVisitor = useKeepVisitorFrame();
  const playMissionDone = usePlayMissionDone();

  const [state, formAction, isPending] = useActionState(
    async (previous: PlanLinkStart | null, formData: FormData) => {
      formData.set(LOCALE_FIELD, locale);
      formData.set("timeZone", getLocalTimeZone());

      keepVisitor();
      const signIn = ensureGuestSession();

      const { data } = await safeAsync(() =>
        answerHere(startAsLearner({ action, formData, signIn }), openingAsGuest(signIn)),
      );

      const answered = data ?? "failed";

      if (answered === "left") {
        return previous;
      }

      const result: PlanLinkStart = answered === "failed" ? { status: "failed" } : answered.answer;

      if (result.status === "started") {
        const { goalId, isNew, onboardingMissions } = result;

        playMissionDone(onboardingMissions, () =>
          router.push(isNew ? getGoalSetupHref(goalId) : "/plan"),
        );
      }

      return result;
    },
    null,
  );

  const failure = useLiveLimit(state && state.status !== "started" ? state : null);
  const blocked = isStartBlocked(failure);

  return (
    <form action={formAction} className="flex flex-col gap-3" ref={form}>
      {!blocked && (
        <PlanLinkStartBar>
          <EnterButton busy={isPending} size="lg" type="submit">
            {t({
              description:
                "Button under a study plan someone else shared: the reader gets a plan of their own for the same subject.",
              message: "Start my own plan",
            })}
          </EnterButton>
        </PlanLinkStartBar>
      )}
      {failure?.status === "limitReached" && (
        <CourseStartFailureNote
          failure={failure}
          onRetry={() => form.current?.requestSubmit()}
          withActions={false}
        />
      )}
      {blocked && failure && (
        <PlanLinkStartBar>
          <div className={PLAN_LINK_ACTIONS_CLASS} data-stacked="">
            <CourseStartBlockedAction failure={failure} />
          </div>
        </PlanLinkStartBar>
      )}
      {failure && failure.status !== "limitReached" && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("That didn’t work. Try again in a moment.")}
        </p>
      )}
      {note && failure?.status !== "limitReached" && (
        <p className="text-muted-foreground text-compact sm:text-sm">{note}</p>
      )}
    </form>
  );
}
