"use client";

import { getFocusTestActions } from "@/app/[lang]/(app)/(onboarding)/start/focus-test-client-actions";
import { FocusTestFlow } from "@zoonk/learn/focus-test/focus-test-flow";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { getChooseFocusHref } from "@zoonk/learner-web/lib/focus-test/focus-test-href";
import { WorkflowRunFollower } from "@zoonk/learner-web/lib/workflow/workflow-run-follower";
import { answerPlanChangeAction } from "@zoonk/learner-web/plan/journey-actions";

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
          run={null}
          subject={subject}
        />
      </OnboardingFrame>
    </GenerationFollowerProvider>
  );
}
