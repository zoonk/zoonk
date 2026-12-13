"use client";

import { type MockOptionView } from "@zoonk/core/exams/mocks/mock-contract";
import { countOptionQuestions } from "@zoonk/core/exams/mocks/mock-option-size";
import { useFormatDuration } from "../_utils/time-format";
import { useMockOptionQuestions } from "./mock-option-labels";

export function OptionSize({ option }: { option: MockOptionView }) {
  const duration = useFormatDuration();
  const questions = useMockOptionQuestions();
  const count = countOptionQuestions(option);

  return (
    <span className="stacked:items-start flex flex-col items-end gap-1.5">
      {count > 0 && <span>{questions(count)}</span>}
      <span>{duration(option.minutes)}</span>
    </span>
  );
}
