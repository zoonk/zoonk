"use client";

import { switchGoal } from "@/app/[lang]/(app)/(learn)/_components/switch-goal";
import { CourseStartFailureNote } from "@/components/public/course-start-failure";
import { isStartBlocked } from "@/components/public/course-start-remedy";
import { useRouter } from "@/i18n/navigation";
import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { MAX_GOAL_TITLE_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { received, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useActionState, useRef, useState } from "react";
import { PlanLinkStartBar } from "./plan-link-start-bar";
import { type StartPlanState } from "./start-plan-action";

/**
 * `note` says what starting gives. A start that would be refused again (the goal limit, a guest's
 * one goal) leaves the screen to the limit's own words and ways on.
 */
export function StartPlanForm({
  action,
  copyGoalId,
  needsTitle,
  note,
}: {
  action: (state: StartPlanState, formData: FormData) => Promise<StartPlanState>;
  copyGoalId?: string;
  needsTitle: boolean;
  note: string;
}) {
  const t = useExtracted();
  const [title, setTitle] = useState("");
  const form = useRef<HTMLFormElement>(null);

  const router = useRouter();

  const [state, formAction, isPending] = useActionState(
    async (previous: StartPlanState, formData: FormData) => {
      formData.set("timeZone", getLocalTimeZone());

      const send = async (): Promise<StartPlanState> => {
        if (copyGoalId) {
          return (await switchGoal(copyGoalId))
            ? { started: true }
            : { failure: { status: "failed" } };
        }

        return action(previous, formData);
      };

      const { data } = await safeAsync(() => answerHere(send(), openingHere()));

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
      {needsTitle && !blocked && (
        <div className="grid gap-2">
          <Label htmlFor="plan-title">
            {t({
              description: "[item-name] A learning goal's name, not a person's name",
              id: "goalDisplayName",
              message: "Name",
            })}
          </Label>
          <Input
            id="plan-title"
            name="title"
            required
            maxLength={MAX_GOAL_TITLE_LENGTH}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
      )}
      {!blocked && (
        <PlanLinkStartBar>
          <EnterButton
            busy={isPending}
            disabled={needsTitle && !title.trim()}
            size="lg"
            type="submit"
          >
            {copyGoalId
              ? t("See plan")
              : t({
                  description:
                    "Button under a study plan someone else shared: the reader gets a plan of their own for the same subject.",
                  message: "Start my own plan",
                })}
          </EnterButton>
        </PlanLinkStartBar>
      )}
      {failure?.status === "limitReached" && (
        <CourseStartFailureNote
          ActionBar={blocked ? PlanLinkStartBar : undefined}
          actionClassName={buttonVariants({ className: "flex-1", size: "lg" })}
          failure={failure}
          onRetry={() => form.current?.requestSubmit()}
          secondaryActionClassName={buttonVariants({
            className: "flex-1",
            size: "lg",
            variant: "outline",
          })}
        />
      )}
      {failure && failure.status !== "limitReached" && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("That didn't work. Try again in a moment.")}
        </p>
      )}
      {!failure && !copyGoalId && (
        <p className="text-muted-foreground text-compact sm:text-sm">{note}</p>
      )}
    </form>
  );
}
