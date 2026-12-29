"use client";

import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { useTrueFalseLabels } from "../../questions/use-true-false-labels";
import { type StudyBlockDetail, type StudyQuestion } from "../session-types";
import { getNetTally } from "./net-tally";
import { type QuestionBlockState } from "./question-block-state";
import { isNetScoredQuestion } from "./question-view";

/**
 * The counts have a `=0` case: Portuguese's "one" form also covers zero ("0 erros", not "0 erro").
 */
export function SwipeScore({
  answers,
  detail,
  question,
}: {
  answers: QuestionBlockState["answers"];
  detail: StudyBlockDetail;
  question: StudyQuestion;
}) {
  const t = useExtracted();
  const { answerLabel } = useTrueFalseLabels(detail.trueFalseLabels);

  if (!isNetScoredQuestion({ detail, question })) {
    return null;
  }

  const questions = detail.questions.filter((item) =>
    isNetScoredQuestion({ detail, question: item }),
  );

  const tally = getNetTally({ answers, questions });

  return (
    <div aria-live="polite" className="flex flex-col gap-1">
      <p className="text-muted-foreground text-compact font-mono text-balance tabular-nums">
        <FactSegments
          lead={
            questions.length < detail.questions.length &&
            `${answerLabel(true)}/${answerLabel(false)}`
          }
          facts={[
            t("{count, plural, =0 {# right} one {# right} other {# right}}", {
              count: tally.right,
            }),
            t("{count, plural, =0 {# wrong} one {# wrong} other {# wrong}}", {
              count: tally.wrong,
            }),
          ]}
          extra={
            <span className="text-foreground font-medium">
              {t("net {net}", { net: String(tally.right - tally.wrong) })}
            </span>
          }
        />
      </p>
      {questions[0]?.itemId === question.itemId && (
        <p className="text-muted-foreground text-xs">{t("A wrong answer cancels a right one")}</p>
      )}
    </div>
  );
}
