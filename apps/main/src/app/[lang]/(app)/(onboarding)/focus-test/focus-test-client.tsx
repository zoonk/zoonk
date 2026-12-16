"use client";

import { answerPlanChangeAction } from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { getFocusTestActions } from "@/app/[lang]/(app)/(onboarding)/start/focus-test-client-actions";
import { useRouter } from "@/i18n/navigation";
import { getChooseFocusHref } from "@/lib/focus-test/focus-test-href";
import { readWarmUp } from "@/lib/goals/read-warm-up";
import { WorkflowRunFollower } from "@/lib/workflow/workflow-run-follower";
import { FocusTestFlow } from "@zoonk/learn/focus-test/focus-test-flow";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";

export function FocusTestClient({
  backHref,
  goalId,
  initial,
  subject,
}: {
  backHref: "/plan" | `/start/${string}`;
  goalId: string;
  initial: React.ComponentProps<typeof FocusTestFlow>["initial"];
  subject: string;
}) {
  const router = useRouter();

  const leave = async () => {
    router.push(backHref);
    return true;
  };

  return (
    <GenerationFollowerProvider follower={WorkflowRunFollower}>
      <OnboardingFrame>
        <FocusTestFlow
          actions={getFocusTestActions(goalId)}
          goalId={goalId}
          host="plan"
          initial={initial}
          onDone={leave}
          plan={{
            // A goal still being set up has no plan page to choose a focus on yet.
            changeFocusHref: backHref === "/plan" ? getChooseFocusHref(goalId) : null,
            decide: (input) => answerPlanChangeAction(goalId, input),
          }}
          readWarmUp={readWarmUp}
          run={null}
          subject={subject}
        />
      </OnboardingFrame>
    </GenerationFollowerProvider>
  );
}
