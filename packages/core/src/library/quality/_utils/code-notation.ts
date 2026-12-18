import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type DrawnLesson } from "../drawn-screens";

const CODE_TEMPLATES = new Set(["codeRunner", "codeTracer", "sqlPlayground"]);
const CODE_FENCE = "```";

/** Logic written as math: ∨, ∧, ¬ and their LaTeX names. */
const LOGIC_SYMBOLS = /[∨∧¬]|\\(?:lor|land|lnot|neg|vee|wedge)(?![a-z])/u;

function teachesCode({ lesson, spec }: { lesson: DrawnLesson; spec: Pick<LessonSpec, "screens"> }) {
  return (
    spec.screens.some((screen) => CODE_TEMPLATES.has(screen.activityTemplate ?? "")) ||
    lesson.screens.some((screen) => JSON.stringify(screen).includes(CODE_FENCE))
  );
}

/**
 * A lesson about code writes a condition the way the program does (`or`, `and`, `not`): a learner
 * who knows the language reads `True or False`, never `True ∨ False`.
 */
export function checkCodeNotation(input: {
  lesson: DrawnLesson;
  spec: Pick<LessonSpec, "screens">;
}): { code: "codeNotation"; problem: string; screen: number }[] {
  if (!teachesCode(input)) {
    return [];
  }

  return input.lesson.screens.flatMap((screen, index) => {
    const symbol = LOGIC_SYMBOLS.exec(JSON.stringify(screen))?.[0];

    return symbol
      ? [
          {
            code: "codeNotation" as const,
            problem: `Writes logic as math ("${symbol}") in a lesson about code. Write the condition as the program does, with the language's own operators (\`or\`, \`and\`, \`not\`), in a code span instead of math.`,
            screen: index,
          },
        ]
      : [];
  });
}
