"use client";

import { getPlacementTestActions } from "@/app/[lang]/(instant)/(app)/(onboarding)/start/placement-test-client-actions";
import { useRouter } from "@/i18n/navigation";
import { readWarmUp } from "@/lib/goals/read-warm-up";
import { OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { PlacementTestFlow } from "@zoonk/learn/placement-test/placement-test-flow";

type FlowProps = React.ComponentProps<typeof PlacementTestFlow>;

export function PlacementTestClient({
  goalId,
  initial,
  offer,
  subject,
}: {
  goalId: string;
  initial: FlowProps["initial"];
  offer: FlowProps["offer"];
  subject: string;
}) {
  const router = useRouter();

  const leaveTo = async (href: "/plan" | `/learn/${string}`) => {
    router.push(href);
    return true;
  };

  return (
    <OnboardingFrame>
      <PlacementTestFlow
        actions={getPlacementTestActions(goalId)}
        goalId={goalId}
        host={{ surface: "plan" }}
        initial={initial}
        offer={offer}
        onLeave={() => leaveTo("/plan")}
        onStartLesson={(lessonId) => leaveTo(`/learn/${lessonId}`)}
        readWarmUp={readWarmUp}
        subject={subject}
      />
    </OnboardingFrame>
  );
}
