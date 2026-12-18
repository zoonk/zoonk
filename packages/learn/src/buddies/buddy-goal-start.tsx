"use client";

import { useExtracted } from "next-intl";
import { TutorMessage, useTutorIdentity } from "../conversation/tutor-identity";
import { getCarryingPaste } from "../onboarding/entry/carried-material";
import { GoalBox } from "../onboarding/entry/goal-box";
import { GoalFieldSubmit, useGoalFieldAction } from "../onboarding/entry/goal-field";
import { TryLessonRow } from "../ready-lessons/ready-lessons-sheet";
import { BUDDY_COLUMN_CLASS, BuddyHeader, BuddyHeaderName } from "./buddy-header";
import { type BuddyStatusView, toLearnBuddy } from "./buddy-status-view";

export function BuddyGoalStart({
  draft = "",
  onOpenStart,
  onSend,
  status,
}: {
  draft?: string;
  /** Opens Start, where a long paste or a link carried from this box goes on as material. */
  onOpenStart: () => void;
  onSend: (goal: string) => void;
  status: BuddyStatusView;
}) {
  const t = useExtracted();
  const buddy = toLearnBuddy({ buddy: status.buddy, status });
  const identity = useTutorIdentity(buddy);
  const goal = useGoalFieldAction({ onSend });

  // The hello says the buddy is an AI, since it opens the conversation (EU AI Act art. 50;
  // Decreto 12.880/2026 art. 11 for minors).
  const greeting = t(
    "Hi! I’m {name}, your AI study buddy. Tell me what you want to learn, and I’ll build your plan.",
    { name: identity.name },
  );

  return (
    <div className={BUDDY_COLUMN_CLASS} data-slot="buddy-goal-start">
      <BuddyHeader
        buddy={buddy}
        name={identity.name}
        nameMenu={<BuddyHeaderName className="px-2">{identity.name}</BuddyHeaderName>}
      />

      <TutorMessage identity={identity} page>
        <p>{greeting}</p>
      </TutorMessage>

      <TryLessonRow className="mt-6" />

      <div className="mt-auto pb-3 lg:pb-6">
        <GoalBox
          classNames={{ words: "[&>textarea]:[--field-limit:min(8rem,25dvh)]" }}
          defaultValue={draft}
          goal={goal}
          onPaste={getCarryingPaste(onOpenStart)}
        >
          <GoalFieldSubmit>{t("Build my plan")}</GoalFieldSubmit>
        </GoalBox>
      </div>
    </div>
  );
}
