"use client";

import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { isLongReading } from "@zoonk/learn/_utils/fills-page";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { LessonQuestionSupport } from "../_components/lesson-question-support";
import { LessonQuestion } from "../_components/lesson-step-text";
import { splitQuestionData } from "../_utils/lesson-aside";
import { isNumberAnswer } from "../_utils/number-answer";
import { ExplainFirstButton } from "../controls/explain-first-button";
import { ANSWER_LENGTH } from "../feedback/lesson-correction";
import { LessonAnswerField } from "./lesson-answer-field";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";

export function TypedAnswerStepView({
  answer,
  isLocked,
  onAnswer,
  result,
  recap,
  step,
}: LessonStepViewProps<StepOf<"typedAnswer">>) {
  const t = useExtracted();
  const spoken = useSpokenText();

  const sample =
    result && !result.checked && result.answerText === null ? result.correctAnswer : null;

  const text = answer?.kind === "typedAnswer" ? answer.text : "";
  const isNumber = isNumberAnswer(step.content.acceptedAnswers);
  const isExplanation = !isNumber && (step.content.acceptedAnswers ?? []).length === 0;
  const { data, question } = splitQuestionData(step.content.question);

  const hasSupport = [step.content.context, step.content.visual, data].some(Boolean);

  const chip = isExplanation && (
    <Eyebrow icon={<PenLineIcon aria-hidden="true" />}>{t("In your own words")}</Eyebrow>
  );

  return (
    <InteractiveStepLayout>
      <QuestionPages
        fillsPage={
          Boolean(step.content.visual) || isLongReading(step.content.context, step.content.question)
        }
        question={
          question && (
            <div className="flex flex-col gap-3">
              {!hasSupport && chip}
              <LessonQuestion>{question}</LessonQuestion>
            </div>
          )
        }
        recap={recap}
        support={
          hasSupport && (
            <div className="flex flex-col gap-3">
              {chip}
              <LessonQuestionSupport
                context={step.content.context}
                data={data}
                visual={step.content.visual}
              />
            </div>
          )
        }
      >
        {sample && sample.length > ANSWER_LENGTH && <LessonRichText text={sample} />}
        {!sample && (
          <LessonAnswerField
            autoFocusOnPointer
            isLocked={isLocked}
            isNumber={isNumber}
            label={spoken.blocks(question)}
            onChange={(value) => onAnswer(value ? { kind: "typedAnswer", text: value } : null)}
            value={text}
          />
        )}

        <ExplainFirstButton />
      </QuestionPages>
    </InteractiveStepLayout>
  );
}
