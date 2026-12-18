"use client";

import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { SlotsExplain } from "../../activities/slots/slots-explain";
import { useLessonPlayer } from "../lesson-player-context";

/** What the learner's rule gives, shown as the sentence is built; "Not now" moves on without one. */
export function SituationRuleResult({
  answer,
  content,
}: {
  answer: ActivityAnswer | null;
  content: ActivityStepContent;
}) {
  const t = useExtracted();
  const { actions } = useLessonPlayer();

  return (
    <div className="flex flex-col gap-4">
      <div aria-live="polite">
        {answer && content.template === "slots" && (
          <SlotsExplain answer={answer} content={content} isCorrect />
        )}
      </div>

      <Button className="self-center" onClick={() => actions.continue()} variant="ghost">
        {t("Not now")}
      </Button>
    </div>
  );
}
