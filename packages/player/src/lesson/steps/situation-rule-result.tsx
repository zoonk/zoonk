"use client";

import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { selectedCard } from "../../activities/slots/selected-card";
import { RuleNotNow, RuleReadout } from "../_components/rule-parts";
import { useLessonPlayer } from "../lesson-player-context";

/** What the learner's rule gives, shown as the sentence is built; "Not now" moves on without one. */
export function SituationRuleResult({
  answer,
  content,
}: {
  answer: ActivityAnswer | null;
  content: ActivityStepContent;
}) {
  const { actions } = useLessonPlayer();
  const ids = answer?.kind === "selection" ? answer.ids : [];

  const results =
    content.template === "slots"
      ? content.fields.slots.flatMap((slot) => selectedCard(slot, ids) ?? [])
      : [];

  return (
    <div className="flex flex-col gap-4">
      {results.map((card) => (
        <RuleReadout key={card.id}>
          <LessonRichText text={card.why} />
        </RuleReadout>
      ))}

      <RuleNotNow onClick={() => actions.continue()} />
    </div>
  );
}
