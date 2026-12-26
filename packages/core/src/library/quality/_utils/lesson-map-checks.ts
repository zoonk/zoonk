import { getLessonMapIdeaKey } from "@zoonk/ai/tasks/lesson-writer/lesson-map";
import {
  type LessonMap,
  type WrittenLesson,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { findBareLatex } from "@zoonk/utils/bare-latex";
import { removeCodeFences } from "@zoonk/utils/code-fence";
import { parseInlineMarkupRanges } from "@zoonk/utils/inline-markup";
import { findMathSpans } from "@zoonk/utils/math-spans";
import { findPlaceholderText, findUnrenderedMarkdown } from "@zoonk/utils/text-flaws";
import { lessonMapSchema } from "../../lessons/lesson-map";
import { type LessonCheckProblem } from "../lesson-code-checks";
import { findArithmeticErrors } from "./arithmetic";
import { findLessonPhrases } from "./lesson-phrases";
import { findTextFlaws } from "./screen-flaws";

type MapFlaw = Pick<LessonCheckProblem, "code" | "problem">;

function hasMath(label: string): boolean {
  return (
    findMathSpans(label).length > 0 || findBareLatex({ layout: "inline", text: label }).length > 0
  );
}

function hasMarkup(label: string): boolean {
  return (
    findUnrenderedMarkdown({ layout: "inline", text: label }).length > 0 ||
    parseInlineMarkupRanges(label).some((range) => range.kind !== "text")
  );
}

/** Every player draws a label as plain text, so math, marks and tags in it show as typed. */
function findLabelFlaws(label: string): MapFlaw[] {
  const problems: (MapFlaw | false)[] = [
    hasMath(label) && {
      code: "rawMath",
      problem: `The label "${label}" shows math as typed, since labels are plain text; name it in words.`,
    },
    hasMarkup(label) && {
      code: "markdown",
      problem: `The label "${label}" shows marks or tags as typed, since labels are plain text; write it without them.`,
    },
    ...findPlaceholderText(label).map((problem) => ({ code: "placeholder" as const, problem })),
  ];

  return problems.filter((problem) => problem !== false);
}

function findIdeaFlaws({
  language,
  locale,
  map,
}: {
  language: string;
  locale: string;
  map: LessonMap;
}): MapFlaw[] {
  const texts = map.ideas.flatMap(({ label, text }) => [
    { flaws: findTextFlaws({ layout: "inline", text }), text },
    ...(label ? [{ flaws: findLabelFlaws(label), text: label }] : []),
  ]);

  return texts.flatMap(({ flaws, text }) => {
    const phrases = findLessonPhrases({ language, text });

    return [
      ...flaws,
      ...findArithmeticErrors({ locale, text: removeCodeFences(text) }).map((error) => ({
        code: "arithmetic" as const,
        problem: `Wrong arithmetic in the summary: ${error}`,
      })),
      ...phrases.framing.map((phrase) => ({
        code: "lessonFraming" as const,
        problem: `The summary talks about the lesson itself ("${phrase}"); state each idea directly.`,
      })),
      ...phrases.filler.map((phrase) => ({
        code: "filler" as const,
        problem: `The summary uses filler ("${phrase}"); cut it and state the idea directly.`,
      })),
    ];
  });
}
export function getLessonMapProblems({
  language,
  locale,
  map,
}: {
  language: string;
  /** The locale the lesson writes its numbers in. */
  locale: string;
  map: LessonMap;
}): LessonCheckProblem[] {
  const parsed = lessonMapSchema.safeParse(map);
  const normalized = map.ideas.map((idea) => getLessonMapIdeaKey(idea));

  const problems = [
    ...findIdeaFlaws({ language, locale, map }),
    !parsed.success && {
      code: "summary" as const,
      problem: `The summary card is invalid: ${parsed.error?.issues.map((issue) => issue.message).join("; ")}.`,
    },
    new Set(normalized).size !== normalized.length && {
      code: "summary" as const,
      problem: "Two summary ideas say the same thing.",
    },
  ];

  return problems
    .filter((problem) => problem !== false)
    .map((problem) => ({ ...problem, screen: null }));
}

/** The app counts the ideas above the screens that teach them, so more ideas than screens skips one. */
export function getIdeaCountProblems({ screens, summary }: WrittenLesson): LessonCheckProblem[] {
  const teaching = screens.filter(
    ({ kind }) => kind === "explanation" || kind === "workedExample",
  ).length;

  return summary.ideas.length > teaching
    ? [
        {
          code: "summary",
          problem: `The summary lists ${summary.ideas.length} ideas, and only ${teaching} screens teach one. A word or a fact taught inside another idea's screen is part of that idea: put them together in one.`,
          screen: null,
        },
      ]
    : [];
}
