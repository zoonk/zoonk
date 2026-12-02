"use client";

import { type MockOptionView } from "@zoonk/core/exams/mocks/mock-contract";
import { PenLineIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type Subject } from "../_components/subject-label";
import { useFormatDuration } from "../_utils/time-format";
import { AreaDot } from "../exam/exam-areas";
import { useMockOptionQuestions } from "./mock-option-labels";

export function OptionMarks({
  option,
  subjects,
}: {
  option: MockOptionView;
  subjects: Map<string, Subject>;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const areas = option.kind === "area" ? [] : option.areas;
  const written = option.written.length > 0 || option.kind === "written";

  if (areas.length === 0 && !written) {
    return null;
  }

  // The written part's own name repeats the subjects ("Languages, Humanities and essay"), and a
  // written option's label already says it's the essay, so the pen is read as one word.
  const essay =
    written && option.kind !== "written"
      ? [
          t({
            description:
              "Read aloud after the subjects a mock exam option asks, for the pen mark that shows it includes the written part, such as “Languages, Humanities and an essay”.",
            message: "an essay",
          }),
        ]
      : [];

  return (
    <span className="flex items-center gap-1.5" data-slot="mock-option-marks">
      {areas.map((area) => (
        <AreaDot key={area} subject={subjects.get(area) ?? "general"} />
      ))}
      {written && <PenLineIcon aria-hidden="true" className="text-muted-foreground size-3.5" />}
      {areas.length + essay.length > 0 && (
        <span className="sr-only">
          {format.list([...areas, ...essay], { type: "conjunction" })}
        </span>
      )}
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
