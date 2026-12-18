import { type TestCase } from "@/lib/types";
import { type ReadColdParams } from "@zoonk/ai/tasks/quality/lesson-cold-read";
import cases from "../../../datasets/lesson-cold-read/cases.json" with { type: "json" };

export type LessonColdReadInput = Pick<ReadColdParams, "language" | "readSoFar" | "screen">;

/**
 * Whether a newcomer can act, on a graded screen the option they'd reach without its key, and on an
 * unscored move whether a context sentence already settles it.
 */
export type LessonColdReadExpected = {
  enoughToAct: boolean;
  key: string | null;
  decidedBy?: boolean;
};

/**
 * Acting screens of real situation lessons from the lesson pipeline eval, read as production reads
 * them (only the screens before, keys removed), and planted defects: an invented term the lesson
 * never explains, a decision whose case was moved to the screen before it, and a context sentence
 * that settles the decision (from the web walk's pathology lesson).
 */
export const TEST_CASES: TestCase<LessonColdReadExpected, LessonColdReadInput>[] = cases.map(
  ({ expected, id, input, language }) => ({
    expected,
    id,
    language,
    origin: "production",
    userInput: input,
  }),
);
