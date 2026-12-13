"use client";

import { useExtracted } from "next-intl";
import { FeedbackLine } from "../../_components/feedback-line";
import { LessonRichText } from "../../rich-text/lesson-rich-text";
import { type Drill } from "./drill-types";

type DrillAnswer = { drill: Drill | null; notSure: boolean; trap: string | null };

function praisesNotGuessing({ drill, notSure }: DrillAnswer): boolean {
  return notSure && drill?.kind === "noGuessing";
}

export function hasDrillAnswerNotes(answer: DrillAnswer): boolean {
  return praisesNotGuessing(answer) || Boolean(answer.trap);
}

export function DrillAnswerNotes({ drill, notSure, trap }: DrillAnswer) {
  const t = useExtracted();

  return (
    <>
      {praisesNotGuessing({ drill, notSure, trap }) && (
        <p className="text-muted-foreground text-sm">
          {t("Good call. Saying you're not sure beats a guess.")}
        </p>
      )}

      {trap && (
        <p className="text-muted-foreground text-sm">
          <FeedbackLine kind="trap" labelClassName="font-medium">
            <LessonRichText text={trap} />
          </FeedbackLine>
        </p>
      )}
    </>
  );
}
