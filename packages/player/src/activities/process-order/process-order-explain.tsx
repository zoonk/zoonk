"use client";

import { stepResults } from "@zoonk/learn/_components/step-results";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { type ActivityCheckedProps } from "../activity-renderer";

/** Each step in the right order with why it comes there, and where the learner had put it. */
export function ProcessOrderExplain({ answer, content }: ActivityCheckedProps<"processOrder">) {
  const { fields } = content;
  const t = useExtracted();
  const order = answer?.kind === "order" ? answer.ids : [];
  const results = stepResults({ expected: fields.steps.map((step) => step.id), order });

  return (
    <ExplainLines label={t("The right order")} ordered>
      {fields.steps.map((step, index) => {
        const had = results[index]?.learnerPosition;

        return (
          <ExplainLine
            key={step.id}
            lead={
              <span className="text-muted-foreground w-4 shrink-0 tabular-nums">{index + 1}</span>
            }
            note={step.why}
          >
            <LessonRichText text={step.text} />

            {had && had !== index + 1 && (
              <span className="text-destructive-text block text-xs">
                {t("You had it at {position}", { position: String(had) })}
              </span>
            )}
          </ExplainLine>
        );
      })}
    </ExplainLines>
  );
}
