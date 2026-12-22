"use client";

import { getLanguagePlanTestActions } from "@/app/[lang]/(app)/(onboarding)/start/language-plan-test-client-actions";
import { isLevelTestOutLevel } from "@zoonk/core/language/level-test/level-test-out-levels";
import { LanguagePlanTestFlow } from "@zoonk/learn/language/level-test/level-test-flow";
import { OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useStartTestOut } from "@zoonk/learner-web/lib/test-out/use-start-test-out";

export function LevelTestClient({
  goalId,
  initial,
  testOutFirst,
  targetLanguage,
  testOutLevel,
}: {
  goalId: string;
  initial: React.ComponentProps<typeof LanguagePlanTestFlow>["initial"];
  /** Opened from a lesson's offer to test out of a level, so that choice comes picked. */
  testOutFirst: boolean;
  targetLanguage: string;
  testOutLevel: string | null;
}) {
  const router = useRouter();
  const startTestOut = useStartTestOut();

  const leaveTo = async (href: "/plan" | `/learn/${string}`) => {
    router.push(href);
    return true;
  };

  return (
    <OnboardingFrame>
      <LanguagePlanTestFlow
        actions={getLanguagePlanTestActions(goalId)}
        goalId={goalId}
        host={{ surface: "plan" }}
        initial={initial}
        onLeave={() => leaveTo("/plan")}
        onStartLesson={(lessonId) => leaveTo(`/learn/${lessonId}`)}
        onStartTestOut={async (picked) => {
          const level = isLevelTestOutLevel(picked) ? picked : null;
          const started = level && (await startTestOut({ goalId, scope: { level } }));
          return started?.status === "started" || started?.status === "nothingToSkip";
        }}
        targetLanguage={targetLanguage}
        testOutFirst={testOutFirst}
        testOutLevel={testOutLevel}
      />
    </OnboardingFrame>
  );
}
