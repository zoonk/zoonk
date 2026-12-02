"use client";

import { type MockOptionView } from "@zoonk/core/exams/mocks/mock-contract";
import { PenLineIcon } from "lucide-react";
import { useFormatter } from "next-intl";
import { type Subject } from "../_components/subject-label";
import { useFormatDuration } from "../_utils/time-format";
import { AreaDot } from "../exam/exam-areas";
import { useMockOptionQuestions } from "./mock-option-labels";

/** Each option's subjects as dots in their hues, and a pen when it has the written part. */
export function OptionMarks({
  option,
  subjects,
}: {
  option: MockOptionView;
  subjects: Map<string, Subject>;
}) {
  const format = useFormatter();
  const areas = option.kind === "area" ? [] : option.areas;
  const written = option.written.length > 0 || option.kind === "written";

  if (areas.length === 0 && !written) {
    return null;
  }

  return (
    <span className="flex items-center gap-1.5" data-slot="mock-option-marks">
      {areas.map((area) => (
        <AreaDot key={area} subject={subjects.get(area) ?? "general"} />
      ))}
      {written && <PenLineIcon aria-hidden="true" className="text-muted-foreground size-3.5" />}
      <span className="sr-only">
        {format.list([...areas, ...option.written], { type: "conjunction" })}
      </span>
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
