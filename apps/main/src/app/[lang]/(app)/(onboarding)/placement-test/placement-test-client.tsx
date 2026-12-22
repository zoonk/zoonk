"use client";

import { getPlacementTestActions } from "@/app/[lang]/(app)/(onboarding)/start/placement-test-client-actions";
import { OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { PlacementTestFlow } from "@zoonk/learn/placement-test/placement-test-flow";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";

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
        subject={subject}
      />
    </OnboardingFrame>
  );
}
