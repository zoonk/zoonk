"use client";

import { type MockOptionView } from "@zoonk/core/exams/mocks/mock-contract";
import { useFormatDuration } from "../_utils/time-format";
import { useExamQuestionCount } from "../exam/use-exam-question-count";

export function OptionSize({ option }: { option: MockOptionView }) {
  const duration = useFormatDuration();
  const questions = useExamQuestionCount();
  const count = option.questions;

  return (
    <span className="stacked:items-start flex flex-col items-end gap-1.5">
      {count > 0 && <span>{questions(count)}</span>}
      <span>{duration(option.minutes)}</span>
    </span>
  );
}
