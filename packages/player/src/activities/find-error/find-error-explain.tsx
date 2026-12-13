"use client";

import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { ACTIVITY_COLOR } from "../_utils/activity-colors";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityCheckedProps } from "../activity-renderer";

/** Which step is wrong, what it should say, and why. */
export function FindErrorExplain({ content, isCorrect }: ActivityCheckedProps<"findError">) {
  const t = useExtracted();
  const { fields } = content;
  const errorId = expectedInteraction(getActivityExpected(content), "selection")?.ids[0];
  const errorIndex = fields.steps.findIndex((step) => step.id === errorId);
  const error = fields.steps[errorIndex];

  return (
    <div className="flex flex-col gap-2 text-sm leading-relaxed" data-slot="activity-explain">
      {!isCorrect && (
        <p>{t("The wrong step is step {number}.", { number: String(errorIndex + 1) })}</p>
      )}

      {error && (
        <p className="flex flex-col">
          <span className={ACTIVITY_COLOR.guess.text}>
            <span className="line-through decoration-2">
              <LessonRichText text={error.text} />
            </span>
          </span>
          <span className={ACTIVITY_COLOR.right.text}>
            <FeedbackLine kind="corrected">
              <span className="font-medium">
                <LessonRichText text={fields.correction} />
              </span>
            </FeedbackLine>
          </span>
        </p>
      )}

      <p className="text-muted-foreground">
        <LessonRichText text={fields.why} />
      </p>
    </div>
  );
}
