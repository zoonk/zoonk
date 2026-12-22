"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { BuddyGoalStart, type BuddyStatusView } from "@zoonk/learn/buddies/buddy-screen";
import { ReadyLessons } from "@zoonk/learner-web/components/learn/ready-lessons";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useSendGoal } from "@zoonk/learner-web/lib/goals/use-send-goal";
import { useSearchParams } from "next/navigation";

/** "Build my plan" is the learner's own press, so it starts reading their words at once. */
export function BuddyGoalStartClient({
  readyLessons,
  status,
}: {
  readyLessons: ReadyLessonsPage;
  status: BuddyStatusView;
}) {
  const sendGoal = useSendGoal();
  const router = useRouter();
  const draft = useSearchParams().get("ask") ?? "";

  return (
    <ReadyLessons firstPage={readyLessons} origin="/buddy">
      <BuddyGoalStart
        draft={draft}
        key={draft}
        onOpenStart={() => router.push("/start")}
        onSend={sendGoal}
        status={status}
      />
    </ReadyLessons>
  );
}
