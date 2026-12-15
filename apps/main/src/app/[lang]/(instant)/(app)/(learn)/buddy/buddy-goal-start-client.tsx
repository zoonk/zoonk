"use client";

import { useRouter } from "@/i18n/navigation";
import { useSendGoal } from "@/lib/goals/use-send-goal";
import { BuddyGoalStart, type BuddyStatusView } from "@zoonk/learn/buddies/buddy-screen";
import { useSearchParams } from "next/navigation";

/** "Build my plan" is the learner's own press, so it starts reading their words at once. */
export function BuddyGoalStartClient({ status }: { status: BuddyStatusView }) {
  const sendGoal = useSendGoal();
  const router = useRouter();
  const draft = useSearchParams().get("ask") ?? "";

  return (
    <BuddyGoalStart
      draft={draft}
      key={draft}
      onOpenStart={() => router.push("/start")}
      onSend={sendGoal}
      status={status}
    />
  );
}
