"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { type ActivityCheckedProps } from "../activity-renderer";
import { shiftAxis } from "./line-crossing-model";
import { useLineWords } from "./line-crossing-parts";
import { shiftOffset } from "./line-crossing-shift";

type Checked = ActivityCheckedProps<"lineCrossing">;

function wrongMoveFeedback({ answer, content }: Pick<Checked, "answer" | "content">) {
  const { feedback, shift } = content.fields;

  if (answer?.kind !== "curveShift") {
    return null;
  }

  if (answer.curve !== shift.line) {
    return feedback.wrongLine;
  }

  return answer.direction === shift.direction ? null : feedback.wrongDirection;
}

/** Which line really moved and which way, with what the learner's own move got wrong. */
export function LineCrossingExplain({ answer, content }: Checked) {
  const lineWords = useLineWords();
  const { fields } = content;
  const shifted = fields.lines.find((line) => line.id === fields.shift.line);
  const feedback = wrongMoveFeedback({ answer, content });

  if (!shifted) {
    return null;
  }

  return (
    <ExplainLines>
      <ExplainLine note={feedback && <LessonRichText text={feedback} />}>
        {lineWords.moved(shifted, shiftOffset(fields.shift), shiftAxis(fields.shift.direction))}
      </ExplainLine>
    </ExplainLines>
  );
}
