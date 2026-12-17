"use client";

import { type MockOptionView } from "@zoonk/core/exams/mocks/mock-contract";
import { useExtracted, useFormatter } from "next-intl";
import { useFormatDuration } from "../_utils/time-format";
import { useExamQuestionCount } from "../exam/use-exam-question-count";

/** An exam of several tests (an objective test in the morning, a written one in the afternoon). */
export function getExamTests(options: readonly MockOptionView[]): number {
  const full = options.find((option) => option.kind === "full");
  const offersEachTest = options.some(({ kind }) => kind === "objective");
  return offersEachTest ? (full?.sections?.length ?? 0) : 0;
}

export function useMockOptionName() {
  const t = useExtracted();
  const format = useFormatter();

  return ({
    option,
    severalDays,
    tests = 0,
  }: {
    option: MockOptionView;
    severalDays: boolean;
    tests?: number;
  }): string => {
    const day = String(option.day ?? 1);

    if (option.kind === "written" || option.kind === "objective") {
      const names = option.sections?.map(({ name }) => name) ?? option.written;
      return names.length > 0 ? format.list(names, { type: "conjunction" }) : t("Written part");
    }

    if (option.kind === "full" && tests > 1) {
      return t("{count, plural, =2 {Both tests} other {All # tests}}", { count: tests });
    }

    if (option.kind === "area") {
      return option.areas[0] ?? option.area ?? t("One subject");
    }

    const unpicked = option.leftOut.flatMap((part) =>
      part.part === "choice" && part.name ? [part.name] : [],
    );

    if (unpicked.length > 0) {
      const names = format.list(unpicked, { type: "conjunction" });

      return severalDays
        ? t("Day {day}, without {names}", { day, names })
        : t("The full exam, without {names}", { names });
    }

    return severalDays ? t("Day {day}", { day }) : t("The full exam");
  };
}

export function useMockOptionDay() {
  const t = useExtracted();

  return (option: MockOptionView, severalDays: boolean): string | undefined => {
    const partial = option.kind === "written" || option.kind === "objective";
    return severalDays && partial ? t("Day {day}", { day: String(option.day ?? 1) }) : undefined;
  };
}

export function useMockOptionSize() {
  const duration = useFormatDuration();
  const questions = useExamQuestionCount();

  return (option: MockOptionView): string =>
    [option.questions > 0 ? questions(option.questions) : null, duration(option.minutes)]
      .filter(Boolean)
      .join(" · ");
}
