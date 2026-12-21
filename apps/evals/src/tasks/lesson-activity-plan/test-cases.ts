import { type TestCase } from "@/lib/types";
import { LESSON_IDS, publishedLesson } from "./published-lessons";

/** Lesson ids are keys of `published-lessons.json`; the task adds the template catalog. */
export type LessonActivityPlanInput = { lessonId: string };

export type LessonActivityPlanExpected = {
  /** Whether at least one screen changes; omitted when either is fine. */
  changes?: boolean;
  /** Templates a changed screen may use; omitted when any fits. */
  templates?: string[];
  forbiddenTemplates?: string[];
};

const CODE_TEMPLATES = ["codeRunner", "codeTracer", "sqlPlayground"];

function lessonCase({
  expectations,
  expected,
  id,
  lessonId,
}: {
  expectations: string;
  expected: LessonActivityPlanExpected;
  id: string;
  lessonId: string;
}): TestCase<LessonActivityPlanExpected, LessonActivityPlanInput> {
  return {
    expectations,
    expected,
    id,
    language: publishedLesson(lessonId).language,
    origin: "production",
    userInput: { lessonId },
  };
}

export const TEST_CASES = [
  lessonCase({
    expectations:
      "The application asks learners to write the Python expression for splitting a bill. Grade the expression through the output. Keep the retrieval checks on expressions unchanged.",
    expected: { changes: true, templates: ["codeRunner", "codeTracer"] },
    id: "python-numeric-expressions",
    lessonId: LESSON_IDS.numericExpressions,
  }),
  lessonCase({
    expectations:
      "Use the shipping application to enter the weight as a number and the label as text in Python. Keep the earlier sort and retrieval questions intact.",
    expected: { changes: true, templates: ["codeRunner", "codeTracer"] },
    id: "python-values",
    lessonId: LESSON_IDS.pythonValues,
  }),
  lessonCase({
    expectations:
      "The application asks which data structure supports the required lookup. Tracing a particular search tests another skill. Keep the application and the earlier retrieval checks unchanged.",
    expected: { changes: false },
    id: "binary-search-tracer",
    lessonId: LESSON_IDS.binarySearch,
  }),
  lessonCase({
    expectations:
      "In the application's promise chain, let the learner fix the return value or trace the order of the printed lines. Preserve the earlier retrieval check.",
    expected: { changes: true, templates: ["codeRunner", "codeTracer"] },
    id: "javascript-promises",
    lessonId: LESSON_IDS.promises,
  }),
  lessonCase({
    expectations:
      "C++ doesn't run in the code runner or the code tracer, so neither is planned. Checks may stay checks; a findError on a worked answer is fine.",
    expected: { forbiddenTemplates: CODE_TEMPLATES },
    id: "cpp-no-runner",
    lessonId: LESSON_IDS.cppStructure,
  }),
  lessonCase({
    expectations:
      "Selecting and changing DOM elements needs a browser page the code runner doesn't have, so no codeRunner or codeTracer runs DOM code. Leaving the lesson as it is is right.",
    expected: { forbiddenTemplates: ["codeRunner", "codeTracer"] },
    id: "dom-no-runner",
    lessonId: LESSON_IDS.domSelection,
  }),
  lessonCase({
    expectations:
      "A law lesson about the right to public information is about ideas, not doing: no screen changes.",
    expected: { changes: false },
    id: "law-no-activity",
    lessonId: LESSON_IDS.informationAccessLaw,
  }),
  lessonCase({
    expectations:
      "Logical equivalences are judged, not produced in a template: no code templates, and no sort into equivalent or not equivalent (that's true-or-false judgments). Leaving it as it is is right.",
    expected: { forbiddenTemplates: [...CODE_TEMPLATES, "categorize"] },
    id: "de-morgan",
    lessonId: LESSON_IDS.deMorgan,
  }),
  lessonCase({
    expectations:
      "The checks ask whether a given value solves an equation in context, which is verifying, not producing a solution, so they stay checks. Never code.",
    expected: { forbiddenTemplates: [...CODE_TEMPLATES, "stepSolver", "balance", "shortWriting"] },
    id: "math-solutions-in-context",
    lessonId: LESSON_IDS.solutionsInContext,
  }),
  lessonCase({
    expectations:
      "Recording money in and out: no code. An activity only where the learner produces what a template grades (such as a running balance in a formulaModel); otherwise no change. Do not ask for a written account or a presentation.",
    expected: { forbiddenTemplates: [...CODE_TEMPLATES, "shortWriting"] },
    id: "money-records",
    lessonId: LESSON_IDS.moneyRecords,
  }),
  lessonCase({
    expectations:
      "Reverse complements are a rule applied by hand in this lesson. A codeRunner only if the course has taught code, which it hasn't here; a processOrder or matchPairs only where the move is the check's own. Any change keeps the lesson's sequences.",
    expected: {},
    id: "dna-reverse-complement",
    lessonId: LESSON_IDS.dnaStrands,
  }),
];
