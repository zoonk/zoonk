import { answerKeyEvidence } from "@/lib/answer-key-evidence";
import { type TaskCodeChecks } from "@/lib/types";
import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { checkWrittenLesson } from "@zoonk/core/library/quality/lesson-code-checks";
import { checkLessonPrograms } from "@zoonk/core/library/quality/lesson-program-checks";
import { getContentFormattingLocale } from "@zoonk/utils/content-place";
import { findNumberFormatFlaws } from "@zoonk/utils/number-format-flaws";
import { findEmDashes } from "@zoonk/utils/text-flaws";
import { type LessonWriterExpected } from "./test-cases";

function findInLesson({
  find,
  lesson,
}: {
  find: (value: unknown) => string[];
  lesson: WrittenLesson;
}): { problem: string; screen: number | null }[] {
  return [
    ...lesson.screens.flatMap((screen, index) =>
      find(screen).map((problem) => ({ problem, screen: index })),
    ),
    ...find(lesson.summary).map((problem) => ({ problem, screen: null })),
  ];
}

type Written = { input: WriteLessonDraftParams; lesson: WrittenLesson };

/** A company's courses leave out the words it avoids. */
function findHouseWordFlaws({ input, lesson }: Written) {
  const avoids = input.houseWords?.avoids ?? [];

  return findInLesson({
    find: (value) => {
      const text = JSON.stringify(value).toLowerCase();
      return avoids.filter((word) => text.includes(word)).map((word) => `Says "${word}".`);
    },
    lesson,
  });
}

/** More than this, and whoever only looks at length does well. */
const MOST_LONGEST = 4;

/** The test at the end of a course only asks, and its longest option is rarely the right one. */
function findTestFlaws({ input, lesson }: Written) {
  if (!input.courseLessons) {
    return [];
  }

  const others = lesson.screens.flatMap((screen, index) =>
    screen.kind === "check" || screen.kind === "mathCheck"
      ? []
      : [{ problem: "A test only asks.", screen: index }],
  );

  const longest = lesson.screens.filter((screen) => {
    const options = screen.kind === "check" ? screen.options : [];
    const right = options.find(({ isCorrect }) => isCorrect)?.text.length ?? 0;
    return right > 0 && options.every(({ isCorrect, text }) => isCorrect || text.length < right);
  });

  return longest.length > MOST_LONGEST
    ? [
        ...others,
        { problem: `The right option is the longest ${longest.length} times.`, screen: null },
      ]
    : others;
}

export const checkLessonWriterOutput: TaskCodeChecks<LessonWriterExpected> = async ({
  output,
  testCase,
}) => {
  const input = testCase.userInput as WriteLessonDraftParams;
  const lesson = JSON.parse(output) as WrittenLesson;

  const result = checkWrittenLesson({
    chapterLessons: input.chapterLessons,
    country: input.country,
    data: input.data,
    language: input.language,
    lesson,
    level: input.level,
    material: input.material,
    shortAnswers: input.shortAnswers,
    sources: input.sources,
    spec: input.spec,
  });

  const problems = [
    // Nothing comes before a test's questions, so none has an earlier sentence to go back to.
    ...result.problems.filter(({ code }) => !(input.courseLessons && code === "basis")),
    ...(await checkLessonPrograms(result.screens)),
    ...findInLesson({ find: findEmDashes, lesson }),
    ...findHouseWordFlaws({ input, lesson }),
    ...findTestFlaws({ input, lesson }),
    ...findInLesson({
      find: (value) =>
        findNumberFormatFlaws({ language: getContentFormattingLocale(input), value }),
      lesson,
    }),
  ];

  if (testCase.id.includes("-scene-")) {
    const index = input.spec.screens.findIndex((screen) => screen.activityTemplate === "scene");
    const screen = lesson.screens[index];
    const gap = testCase.id.endsWith("-gap");

    if (
      gap
        ? screen?.kind !== "check" || !screen.practiceGap
        : screen?.kind !== "activity" || screen.template !== "scene"
    ) {
      problems.push({
        problem: gap
          ? "Record why the kit cannot perform this action."
          : "Preserve the planned scene.",
        screen: index,
      });
    }
  }

  if (testCase.expected) {
    const index = input.spec.screens.findIndex(
      (screen) => screen.activityTemplate === "shortWriting",
    );

    const screen = lesson.screens[index];
    const writes = testCase.expected.writesProse;

    if (writes ? screen?.kind !== "activity" : screen?.kind !== "check" || !screen.practiceGap) {
      problems.push({
        problem: writes
          ? "Let the learner compose an original text."
          : "Replace the writing task with a standalone check and record the practice gap.",
        screen: index,
      });
    }
  }

  const failingScreens = new Set(problems.map((problem) => problem.screen ?? -1));
  const total = input.spec.screens.length + 1;

  return {
    ...answerKeyEvidence((label) => ({
      ...lesson,
      screens: lesson.screens.map((screen, index) => {
        const locator = `screens[${index}]`;

        switch (screen.kind) {
          case "check":
          case "hookGuess":
          case "mathCheck":
          case "typedAnswer":
            return label(screen, locator);
          case "activity": {
            const converted = result.screens[index];

            return label(
              converted?.ok ? { ...screen, content: converted.content } : screen,
              locator,
            );
          }
          case "explanation":
          case "hookText":
          case "workedExample":
            return screen;
          default:
            return screen satisfies never;
        }
      }),
    })),
    passed: total - failingScreens.size,
    problems: problems.map((problem) =>
      problem.screen === null
        ? `Lesson: ${problem.problem}`
        : `Screen ${problem.screen + 1}: ${problem.problem}`,
    ),
    total,
  };
};
