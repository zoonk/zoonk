import { type CodeCheckResult, type Task, type TestCase } from "@/lib/types";
import {
  type WriteDrawnLessonParams,
  writeDrawnLesson,
} from "@zoonk/ai/tasks/drawn-lesson/write-drawn-lesson";
import { describeDrawing } from "@zoonk/core/library/drawings/drawing-sheet";
import { checkWords } from "@zoonk/core/library/drawings/make-drawn-lesson";
import { recordDrawing } from "@zoonk/core/library/drawings/program/record-drawing";
import { DRAWN_LESSONS, type DrawnLessonCase } from "../draw-lesson/drawn-lessons";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";

type WriteDrawnLessonInput = Pick<WriteDrawnLessonParams, "brief" | "plan" | "usedSituations">;

const CHECKS = 10;
const JUDGED_LESSON = "pt-just-cause-dismissal";

/** Its candidates judge statements, and the lesson is also for those of exams that never do. */
const RIGHT_OR_WRONG_EXAM = {
  name: "Concurso do INSS, Técnico do Seguro Social",
  style:
    "trueFalse: Cada item é julgado como CERTO ou ERRADO, de acordo com o comando a que se refere. Cada item errado anula um item certo.",
};

function findLesson(id: string): DrawnLessonCase {
  const lesson = DRAWN_LESSONS.find((one) => one.id === id);

  if (!lesson) {
    throw new Error(`There's no drawn lesson called ${id}`);
  }

  return lesson;
}

function toCase(
  { brief, id, plan, usedSituations }: DrawnLessonCase,
  exams: WriteDrawnLessonInput["brief"]["exams"] = brief.exams,
) {
  return {
    id,
    userInput: {
      brief: { ...brief, exams },
      language: brief.language,
      lesson: id,
      plan,
      usedSituations,
    },
  };
}

/** The check every lesson passes before it's saved. */
async function checkWrittenWords({
  output,
  testCase,
}: {
  output: string;
  testCase: TestCase;
}): Promise<CodeCheckResult> {
  const { brief, lesson } = testCase.userInput as WriteDrawnLessonInput & { lesson: string };
  const { program } = findLesson(lesson);
  const { problems } = await checkWords({ answer: JSON.parse(output), brief, program });
  const all = [...problems.broken, ...problems.weak];

  return {
    blockingProblems: problems.broken,
    passed: Math.max(0, CHECKS - all.length),
    problems: all,
    total: CHECKS,
  };
}

export const writeDrawnLessonTask: Task<WriteDrawnLessonInput & { lesson: string }, unknown> = {
  codeChecks: checkWrittenWords,
  criteria: [
    PLAIN_LANGUAGE_CRITERION,
    {
      expectations:
        "It holds the learner's hand: what it is, what it's for, what each part of the drawing is, then one change at a time, saying what's about to happen and where to look before it happens, and why it came out that way after. No screen says again what another said. A screen a learner has to work out, or that asks for something not shown yet, loses them.",
      id: "steps",
      label: "One step at a time",
    },
    {
      expectations:
        "The words match the drawing: what they call each thing is what's written on it, and every result, number and place they name is what the drawing shows there. A miss says what happened and what to do next.",
      id: "match",
      label: "Matches the drawing",
    },
  ],
  description:
    "Write everything a lesson says on its drawing, from what it is to the last question",
  generate: async ({ lesson, ...input }) => {
    const { program } = findLesson(lesson);
    const drawing = describeDrawing(program, await recordDrawing(program));
    const { written, ...call } = await writeDrawnLesson({ ...input, drawing, libraryInput: true });

    return { ...call, data: written };
  },
  id: "write-drawn-lesson",
  name: "Drawn lesson words",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner reads it",
    reason: "Shared lessons spread a pricier model's cost over many readers",
    waits: "A learner may be waiting for the lesson",
  },
  requiresAnswerKeyCheck: true,
  testCases: [
    ...DRAWN_LESSONS.map((lesson) => toCase(lesson)),
    // Written for a Certo or Errado exam, its last questions reached candidates who pick one of five.
    {
      ...toCase(findLesson(JUDGED_LESSON), [RIGHT_OR_WRONG_EXAM]),
      id: "pt-exam-right-or-wrong",
      origin: "production",
    },
  ],
};
