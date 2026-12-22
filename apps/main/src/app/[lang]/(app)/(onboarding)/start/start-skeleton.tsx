"use client";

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
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DRAFT_PARAM } from "@zoonk/learner-web/onboarding/start-params";
import { useSearchParams } from "next/navigation";

export function StartSkeleton() {
  const router = useRouter();
  const searchParams = useSearchParams();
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
        sentAt={handedOff.sentAt}
      />
    ) : (
      <StartEntrySkeleton />
    );
  }

  const sent = getSentGoal(draftId);

  return sent?.pending ? (
    <StartSentGoal onBack={() => router.back()} goal={sent.prompt} sentAt={sent.sentAt} />
  ) : (
    <StartWaitSkeleton />
  );
}
