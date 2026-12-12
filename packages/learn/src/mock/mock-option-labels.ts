"use client";

import { type MockOptionView } from "@zoonk/core/exams/mocks/mock-contract";
import { useExtracted, useFormatter } from "next-intl";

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

export function useMockOptionDetail() {
  const t = useExtracted();

  return (option: MockOptionView, severalDays: boolean): string => {
    const partial = option.kind === "written" || option.kind === "objective";
    const day = severalDays && partial ? t("Day {day}", { day: String(option.day ?? 1) }) : null;

    const sessions = new Set(
      (option.sections ?? []).flatMap(({ session }) => (session ? [session] : [])),
    );

    return [day, ...sessions].filter(Boolean).join(" · ");
  };
}

export function useMockOptionQuestions() {
  const t = useExtracted();

  return (questions: number): string =>
    t({
      description:
        "[assessment-count] Number of questions in an assessment or practice activity, including questions answered.",
      message: "{count, plural, one {# question} other {# questions}}",
      values: { count: questions },
    });
}

export function useOptionSubjects() {
  const questions = useMockOptionQuestions();
  const format = useFormatter();

  return (option: MockOptionView): string | undefined => {
    if (option.kind === "area" || option.kind === "written") {
      return undefined;
    }

    const areas = format.list(option.areas, { type: "conjunction" });

    const written = option.written.map((name) => {
      const count = option.sections?.find(
        (part) => part.kind === "written" && part.name === name,
      )?.questions;

      return option.questions && count ? [name, questions(count)].join(" · ") : name;
    });

    return [areas, ...written].filter(Boolean).join(" · ") || undefined;
  };
}
