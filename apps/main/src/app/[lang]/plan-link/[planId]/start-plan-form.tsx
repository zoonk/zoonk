"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { received, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import {
  CourseStartBlockedAction,
  CourseStartFailureNote,
} from "@zoonk/learner-web/components/course-start/course-start-failure";
import { isStartBlocked } from "@zoonk/learner-web/components/course-start/course-start-remedy";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { answerHere, openingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useActionState, useRef } from "react";
import { PLAN_LINK_ACTIONS_CLASS, PlanLinkStartBar } from "./plan-link-start-bar";
import { type StartPlanState } from "./start-plan-action";

/**
 * `note` says what starting gives, until a limit's own words take its place. A start that would be
 * refused again (the goal limit, a guest's one goal) also gives its button to the limit's way on.
 */
export function StartPlanForm({
  action,
  note,
}: {
  action: (state: StartPlanState, formData: FormData) => Promise<StartPlanState>;
  note: string;
}) {
  const t = useExtracted();
  const form = useRef<HTMLFormElement>(null);

  const router = useRouter();

  const [state, formAction, isPending] = useActionState(
    async (previous: StartPlanState, formData: FormData) => {
      formData.set("timeZone", getLocalTimeZone());

      const { data } = await safeAsync(() => answerHere(action(previous, formData), openingHere()));

      const answered = data ?? "failed";

      if (answered === "left") {
        return previous;
      }

      const result: StartPlanState =
        answered === "failed" ? { failure: { status: "failed" } } : answered.answer;

      if (result && "started" in result) {
        router.push("/plan");
      }

      return result && "failure" in result && result.failure.status === "limitReached"
        ? { failure: received(result.failure) }
        : result;
    },
    null,
  );

  const failure = useLiveLimit(state && "failure" in state ? state.failure : null);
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
      {failure?.status !== "limitReached" && (
        <p className="text-muted-foreground text-compact sm:text-sm">{note}</p>
      )}
    </form>
  );
}
