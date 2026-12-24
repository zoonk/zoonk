import {
  type LessonScreen,
  type LessonSpec,
  isPlannedActivity,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import {
  type LessonMap,
  type WrittenLesson,
  type WrittenScreen,
  getWrittenKinds,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type ContentStage, type CourseLevel } from "@zoonk/db";
import { removeCodeFences } from "@zoonk/utils/code-fence";
import { getContentFormattingLocale } from "@zoonk/utils/content-place";
import { removeMarkdownTables } from "@zoonk/utils/markdown-table";
import { findOptionPositionReferences } from "../_utils/answer-options";
import { listOfficialTexts } from "../sources/copied-words";
import { type ConvertedScreen, toStepContent } from "../steps/written-screens";
import { findArithmeticErrors } from "./_utils/arithmetic";
import { findLongChoices } from "./_utils/choice-length";
import { getCopiedProblems } from "./_utils/copied-problems";
import { withDrawnSources } from "./_utils/drawn-sources";
import { getIdeaCountProblems, getLessonMapProblems } from "./_utils/lesson-map-checks";
import { findLessonPhrases } from "./_utils/lesson-phrases";
import { findLongSentences } from "./_utils/reading-level";
import { type findRepeatedExamples, getRepeatedExampleProblems } from "./_utils/repeated-examples";
import { findRepeatedQuestions } from "./_utils/repeated-questions";
import { findAnswerFlaws, findTextFlaws } from "./_utils/screen-flaws";
import { getScreenSourceCredit } from "./_utils/screen-source-credit";
import { getScreenTexts } from "./_utils/screen-texts";
import { canHaveImage, getScreenVisualProblems } from "./_utils/screen-visuals";
import { type DataTables } from "./_utils/table-cells";
import { findTermsUsedBeforeExplained } from "./_utils/term-order";
import { type DrawnScreen, drawLessonScreens } from "./drawn-screens";
import { type LessonFlowCheckCode, checkLessonFlow } from "./lesson-flow-checks";

type LessonCheckCode =
  | LessonFlowCheckCode
  | "activityProgram"
  | "activityTemplate"
  | "answerKey"
  | "arithmetic"
  | "copied"
  | "duplicateOptions"
  | "filler"
  | "invalidContent"
  | "lessonFraming"
  | "markdown"
  | "optionData"
  | "optionPosition"
  | "placeholder"
  | "rawMath"
  | "longChoice"
  | "longSentence"
  | "repeatedExample"
  | "repeatedQuestion"
  | "screenCount"
  | "screenKind"
  | "summary"
  | "termOrder"
  | "visual"
  | "visualData";

export type LessonCheckProblem = { code: LessonCheckCode; problem: string; screen: number | null };

type ScreenCheckInput = {
  fallbackScreens: readonly number[];
  index: number;
  language: string;
  level: CourseLevel;
  numberLocale: string;
  screen: DrawnScreen;
  specScreen: LessonScreen;
  shortAnswers: boolean;
  stage?: ContentStage | null;
};

type Problem = { code: LessonCheckCode; problem: string } | false;

function getKindProblems({
  fallbackScreens,
  index,
  screen,
  specScreen,
  shortAnswers,
}: ScreenCheckInput): Problem[] {
  const kinds = getWrittenKinds({ ...specScreen, shortAnswers });
  const plannedActivity = isPlannedActivity(specScreen);

  const fallback =
    plannedActivity &&
    screen.kind === "check" &&
    (fallbackScreens.includes(index) || Boolean(screen.practiceGap));

  return [
    !kinds.includes(screen.kind) &&
      !fallback && {
        code: "screenKind",
        problem: `Planned as ${specScreen.kind} but written as ${screen.kind}; write it as ${kinds.join(" or ")}.`,
      },
    screen.kind === "activity" &&
      plannedActivity &&
      screen.template !== specScreen.activityTemplate && {
        code: "activityTemplate",
        problem: `Uses the ${screen.template} template; the plan asks for ${specScreen.activityTemplate}.`,
      },
  ];
}

function hasShuffledOptions(screen: WrittenScreen): boolean {
  return screen.kind === "check" || screen.kind === "hookGuess";
}

function getTextProblems({
  language,
  numberLocale,
  screen,
  stage,
}: Pick<ScreenCheckInput, "language" | "level" | "numberLocale" | "stage"> & {
  screen: WrittenScreen;
}): Problem[] {
  const texts = getScreenTexts(screen);

  const answers = texts
    .filter(({ role }) => role === "answer" || role === "rightOption")
    .map(({ text }) => removeCodeFences(text));

  const textProblems = texts.flatMap((screenText) => {
    const { prose, role, text } = screenText;
    const words = removeCodeFences(text);
    const phrases = findLessonPhrases({ language, text: words });
    const positions = hasShuffledOptions(screen) ? findOptionPositionReferences(words) : [];

    return [
      ...findTextFlaws(screenText),
      ...positions.map((phrase) => ({
        code: "optionPosition" as const,
        problem: `Points at an option by its place ("${phrase}"), but options are shuffled before learners see them; name the option by what it says instead.`,
      })),
      ...phrases.framing.map((phrase) => ({
        code: "lessonFraming" as const,
        problem: `Talks about the lesson itself ("${phrase}"); open with the idea instead.`,
      })),
      ...phrases.filler.map((phrase) => ({
        code: "filler" as const,
        problem: `Uses filler ("${phrase}"); cut it and say the idea directly.`,
      })),
      ...(prose
        ? findLongSentences({ language, stage, text: removeMarkdownTables(words) })
        : []
      ).map((sentence) => ({
        code: "longSentence" as const,
        problem: `This sentence is too long to read at a glance; split it into two short ones: "${sentence}"`,
      })),
      ...findArithmeticErrors({ answers, locale: numberLocale, role, text: words }).map(
        (error) => ({
          code: "arithmetic" as const,
          problem:
            role === "question"
              ? `In the question or its context, ${error} If the learner must judge this claim, keep it and show the same calculation done correctly in the answer feedback. Otherwise fix the calculation.`
              : `Wrong arithmetic: ${error}`,
        }),
      ),
    ];
  });

  const longChoices = findLongChoices({ language, screen, stage }).map((problem) => ({
    code: "longChoice" as const,
    problem,
  }));

  return [...textProblems, ...longChoices, ...findAnswerFlaws({ language, screen })];
}

/** @internal Its tests check one screen's text. */
export function checkScreenText(input: Parameters<typeof getTextProblems>[0]): string[] {
  return getTextProblems(input).flatMap((problem) => (problem ? [problem.problem] : []));
}

function exploresTemplate(converted: ConvertedScreen): boolean {
  return converted.ok && "explore" in converted.content;
}

function checkScreen(input: ScreenCheckInput): {
  converted: ConvertedScreen;
  problems: LessonCheckProblem[];
} {
  const allowImage = canHaveImage(input);

  const converted = toStepContent(input.screen, {
    allowImage,
    language: input.language,
    numberLocale: input.numberLocale,
  });

  const contentProblems: Problem[] = converted.ok
    ? []
    : converted.problems.map((problem) => ({ code: "invalidContent", problem }));

  const problems = [
    ...getKindProblems(input),
    ...contentProblems,
    ...getTextProblems(input),
    ...getScreenVisualProblems({ ...input, allowImage, explores: exploresTemplate(converted) }).map(
      (problem) => ({ code: "visual" as const, problem }),
    ),
  ]
    .filter((problem) => problem !== false)
    .map((problem) => ({ ...problem, screen: input.index }));

  return { converted, problems };
}

function getTermOrderProblems(lesson: WrittenLesson): LessonCheckProblem[] {
  return findTermsUsedBeforeExplained(lesson.screens).map(({ introducedAt, term, usedAt }) => ({
    code: "termOrder",
    problem: `Uses "${term}" before screen ${introducedAt + 1} explains it. Explain it in everyday words before this screen uses it, or say it here without the term.`,
    screen: usedAt,
  }));
}

function getRepeatedQuestionProblems(screens: readonly WrittenScreen[]): LessonCheckProblem[] {
  return findRepeatedQuestions(screens).map(({ repeats, screen }) => ({
    code: "repeatedQuestion",
    problem: `Asks the question of screen ${repeats + 1} again with other numbers or names. Keep this screen's idea but ask something new about it: the reverse question, a harder case, a mistake to spot or a decision in a real situation.`,
    screen,
  }));
}

export function toReviewedLesson({
  lesson,
  screens,
}: {
  lesson: WrittenLesson;
  screens: readonly ConvertedScreen[];
}): { screens: { content: unknown; kind: string }[]; summary: LessonMap } {
  return {
    screens: lesson.screens.map((written, index) => {
      const converted = screens[index];

      if (!converted?.ok) {
        return { content: written, kind: written.kind };
      }

      const newNumbers = converted.mathItem?.math.variables;

      return {
        content: newNumbers ? { ...converted.content, newNumbers } : converted.content,
        kind: converted.kind,
      };
    }),
    summary: lesson.summary,
  };
}

export function checkWrittenLesson({
  fallbackScreens = [],
  chapterLessons,
  country = null,
  data = [],
  language,
  lesson,
  level,
  material,
  sources,
  spec,
  stage,
  shortAnswers = false,
}: {
  fallbackScreens?: readonly number[];
  chapterLessons?: Parameters<typeof findRepeatedExamples>[0]["chapterLessons"];
  country?: string | null;
  data?: DataTables;
  language: string;
  lesson: WrittenLesson;
  level: CourseLevel;
  material?: string;
  sources?: string;
  spec: LessonSpec;
  stage?: ContentStage | null;
  shortAnswers?: boolean;
}): { problems: LessonCheckProblem[]; screens: ConvertedScreen[] } {
  const numberLocale = getContentFormattingLocale({ country, language });
  const lessonInput = { fallbackScreens, language, level, numberLocale, shortAnswers, stage };
  const { drawings, lesson: drawn } = drawLessonScreens({ lesson, tables: data });

  const checked = drawn.screens.flatMap((screen, index) => {
    const specScreen = spec.screens[index];
    return specScreen ? [checkScreen({ ...lessonInput, index, screen, specScreen })] : [];
  });

  const dataProblems = drawings.flatMap((drawing, index) =>
    [...drawing.problems, getScreenSourceCredit(drawing.screen) ?? []]
      .flat()
      .map((problem) => ({ code: "visualData" as const, problem, screen: index })),
  );

  const countProblem: LessonCheckProblem[] =
    lesson.screens.length === spec.screens.length
      ? []
      : [
          {
            code: "screenCount",
            problem: `Has ${lesson.screens.length} screens; the plan has ${spec.screens.length}, one per planned screen.`,
            screen: null,
          },
        ];

  const screens = checked.map((result, index) =>
    withDrawnSources({ converted: result.converted, tables: drawings[index]?.tables ?? [] }),
  );

  return {
    problems: [
      ...countProblem,
      ...dataProblems,
      ...checked.flatMap((result) => result.problems),
      ...checkLessonFlow({ lesson: drawn, screens, spec }),
      ...getTermOrderProblems(drawn),
      ...getRepeatedExampleProblems({
        chapterLessons,
        documents: [material, sources].filter(Boolean).join("\n"),
        locale: numberLocale,
        screens: drawn.screens,
        spec,
      }),
      ...getRepeatedQuestionProblems(drawn.screens),
      ...(spec.curriculum
        ? getCopiedProblems({
            screens: drawn.screens,
            sources: listOfficialTexts(spec.curriculum.items, sources),
          })
        : []),
      ...getLessonMapProblems({ language, locale: numberLocale, map: drawn.summary }),
      ...(stage ? getIdeaCountProblems(drawn) : []),
    ],
    screens,
  };
}
