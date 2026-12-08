"use client";

import { type MockOptionView } from "@zoonk/core/exams/mocks/mock-contract";
import { useExtracted, useFormatter } from "next-intl";

/** An exam of several tests (an objective test in the morning, a written one in the afternoon). */
export function getExamTests(options: readonly MockOptionView[]): number {
  const full = options.find((option) => option.kind === "full");
  const offersEachTest = options.some(({ kind }) => kind === "objective" || kind === "written");
  return offersEachTest ? (full?.sections?.length ?? 0) : 0;
}

/** One test of an exam of several is named as the notice names it; all of them, by their count. */
function getTestName(
  option: MockOptionView,
  tests: number,
): { kind: "one"; name: string } | { count: number; kind: "tests" } | null {
  const sections = option.sections ?? [];
  const [section] = sections;

  if ((option.kind === "objective" || option.kind === "written") && section) {
    return { kind: "one", name: section.name };
  }

  return option.kind === "full" && tests > 1 ? { count: tests, kind: "tests" } : null;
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
    const testName = severalDays ? null : getTestName(option, tests);

    if (testName) {
      return testName.kind === "tests"
        ? t("{count, plural, =2 {Both tests} other {All # tests}}", { count: testName.count })
        : testName.name;
    }

    if (option.kind === "written") {
      return t({
        description: "A mock exam option that is only the exam's written part, an essay.",
        message: "Essay",
      });
    }

    if (option.kind === "area") {
      return option.areas[0] ?? option.area ?? t("One subject");
    }

    if (option.kind === "half") {
      return severalDays ? t("Half of day {day}", { day }) : t("Half the exam");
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

/**
 * A test of an exam of several says when it happens, if the notice says; its name says the rest.
 * The notice's own words for each session are labels, so they're listed apart, not set in a sentence.
 */
function getMockOptionSessions(option: MockOptionView): string | null {
  if ((option.sections?.length ?? 0) === 0 || option.kind === "half") {
    return null;
  }

  const sessions = (option.sections ?? []).flatMap(({ session }) => (session ? [session] : []));
  return sessions.join(" · ") || null;
}

/** A written test on an exam of several days is named for itself, so its day goes under the name. */
export function useMockOptionDetail() {
  const t = useExtracted();

  return (option: MockOptionView, severalDays: boolean): string | null => {
    const sessions = getMockOptionSessions(option);

    if (sessions || !severalDays || option.kind !== "written") {
      return sessions;
    }

    return t("Day {day}", { day: String(option.day ?? 1) });
  };
}

/** A written test's questions are its tasks, which the objective count leaves out. */
function countQuestions(option: Pick<MockOptionView, "questions" | "sections">): number {
  const sections = option.sections ?? [];

  return sections.length > 0
    ? sections.reduce((sum, section) => sum + (section.questions ?? 0), 0)
    : option.questions;
}

export function useMockOptionQuestions() {
  const t = useExtracted();

  return (option: Pick<MockOptionView, "kind" | "questions" | "sections" | "written">): string => {
    const questions = countQuestions(option);

    if (option.kind === "written") {
      return t({
        description:
          "A mock exam option's size when it is only the exam's written part, such as “1 essay”.",
        message: "{count, plural, one {# essay} other {# essays}}",
        values: { count: questions || Math.max(1, option.written.length) },
      });
    }

    return t({
      description:
        "[assessment-count] Number of questions in an assessment or practice activity, including questions answered.",
      message: "{count, plural, one {# question} other {# questions}}",
      values: { count: questions },
    });
  };
}

function hasWritten(option: MockOptionView): boolean {
  return option.written.length > 0 || option.kind === "written";
}

/** The subjects an option asks, in words, for the line under its name. */
export function useOptionSubjects() {
  const t = useExtracted();
  const format = useFormatter();

  const essay = t({
    description:
      "After the subjects a mock exam option asks, for the pen mark that shows it includes the written part, such as “Languages, Humanities and an essay”.",
    message: "an essay",
  });

  // The written part's own name repeats the subjects ("Languages, Humanities and essay"), and a
  // written option's label already says it's the essay, so the pen is read as one word.
  return (option: MockOptionView): string | undefined => {
    const areas = option.kind === "area" ? [] : option.areas;
    const parts = hasWritten(option) && option.kind !== "written" ? [...areas, essay] : areas;

    return parts.length > 0 ? format.list(parts, { type: "conjunction" }) : undefined;
  };
}
