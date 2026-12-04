"use client";

import { type MockOptionView, type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { PenLineIcon } from "lucide-react";
import { useFormatDuration } from "../_utils/time-format";
import { AreaDot } from "../exam/exam-areas";
import { hasWritten, useMockOptionQuestions } from "./mock-option-labels";

/** Each subject's color and a pen for the written part; the line under the option names them. */
export function OptionMarks({
  areaColors,
  option,
}: {
  areaColors: MockOptionsView["areaColors"];
  option: MockOptionView;
}) {
  const areas = option.kind === "area" ? [] : option.areas;
  const written = hasWritten(option);

  if (areas.length === 0 && !written) {
    return null;
  }

  return (
    <span aria-hidden="true" className="flex items-center gap-1.5" data-slot="mock-option-marks">
      {areas.map((area) => (
        <AreaDot colorKey={areaColors[area] ?? "general"} key={area} />
      ))}
      {written && <PenLineIcon className="text-muted-foreground size-3.5" />}
    </span>
  );
}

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
