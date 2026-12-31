"use client";

import { BuddyGoalStart, type BuddyStatusView } from "@zoonk/learn/buddies/buddy-screen";
import { type OfferedLessons } from "@zoonk/learn/ready-lessons/ready-lessons-context";
import { BUDDY_QUESTION_PARAM } from "@zoonk/utils/typed-words-params";
import { useSearchParams } from "next/navigation";
import { ReadyLessons } from "../components/learn/ready-lessons";
import { useRouter } from "../i18n/navigation";
import { useSendGoal } from "../lib/goals/use-send-goal";

/** "Build my plan" is the learner's own press, so it starts reading their words at once. */
export function BuddyGoalStartClient({
  readyLessons,
  status,
}: {
  readyLessons: OfferedLessons;
  status: BuddyStatusView;
}) {
  const sendGoal = useSendGoal();
  const router = useRouter();
  const draft = useSearchParams().get(BUDDY_QUESTION_PARAM) ?? "";

  return (
    <ReadyLessons lessons={readyLessons} origin="/buddy">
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
