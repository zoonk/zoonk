"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { TUTOR_SUGGESTION_CLASS } from "../conversation/tutor-composer";
import { TutorMessage, useTutorIdentity } from "../conversation/tutor-identity";
import { getCarryingPaste } from "../onboarding/entry/carried-material";
import { GoalBox } from "../onboarding/entry/goal-box";
import { useGoalExamples } from "../onboarding/entry/goal-examples";
import { GoalFieldSubmit, useGoalFieldAction } from "../onboarding/entry/goal-field";
import { BUDDY_COLUMN_CLASS, BuddyHeader, BuddyHeaderName } from "./buddy-header";
import { type BuddyStatusView, toLearnBuddy } from "./buddy-status-view";

/** As many as fit a phone's width in two lines, drawn as the buddy's own chips. */
const SHOWN_EXAMPLES = 3;

function GoalChips({ onPick }: { onPick: (goal: string) => void }) {
  const t = useExtracted();
  const examples = useGoalExamples().slice(0, SHOWN_EXAMPLES);

  return (
    <ul aria-label={t("Examples")} className="flex flex-wrap gap-2">
      {examples.map(({ label }) => (
        <li className="min-w-0" key={label}>
          <Button
            className={TUTOR_SUGGESTION_CLASS}
            onClick={() => onPick(label)}
            variant="outline"
          >
            {label}
          </Button>
        </li>
      ))}
    </ul>
  );
}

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
    "Hi! I'm {name}, your AI study buddy. Tell me what you want to learn, and I'll build your plan.",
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

      <GoalChips onPick={goal.fill} />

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
