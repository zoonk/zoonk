"use client";

import { type MockOptionView } from "@zoonk/core/exams/mocks/mock-contract";
import { useFormatDuration } from "../_utils/time-format";
import { useMockOptionQuestions } from "./mock-option-labels";

export function OptionSize({ option }: { option: MockOptionView }) {
  const duration = useFormatDuration();
  const questions = useMockOptionQuestions();

  return (
    <span className="flex flex-col items-end gap-1.5">
      <span>{questions(option)}</span>
      <span>{duration(option.minutes)}</span>
    </span>
  );
}
