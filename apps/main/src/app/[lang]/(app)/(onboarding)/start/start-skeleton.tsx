"use client";

import { hasAccount } from "@/components/public/no-account-note";
import { useRouter } from "@/i18n/navigation";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import {
  forgetHandedOffGoal,
  getHandedOffGoal,
  getSentGoal,
} from "@zoonk/learn/onboarding/entry/understanding-start";
import {
  StartEntrySkeleton,
  StartSentGoal,
  StartWaitSkeleton,
} from "@zoonk/learn/onboarding/onboarding-skeletons";
import { useSearchParams } from "next/navigation";
import { DRAFT_PARAM } from "./start-params";

export function StartSkeleton() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const learner = useLearnerSummary();
  const draftId = searchParams.get(DRAFT_PARAM);

  if (!draftId) {
    const handedOff = getHandedOffGoal();

    return handedOff ? (
      <StartSentGoal
        goal={handedOff.goal}
        onBack={() => {
          forgetHandedOffGoal(handedOff);
          router.back();
        }}
        hasAccount={hasAccount(learner)}
        sentAt={handedOff.sentAt}
      />
    ) : (
      <StartEntrySkeleton />
    );
  }

  const sent = getSentGoal(draftId);

  return sent?.pending ? (
    <StartSentGoal
      onBack={() => router.back()}
      goal={sent.prompt}
      hasAccount={hasAccount(learner)}
      sentAt={sent.sentAt}
    />
  ) : (
    <StartWaitSkeleton />
  );
}
