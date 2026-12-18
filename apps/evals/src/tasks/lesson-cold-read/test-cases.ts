import { type TestCase } from "@/lib/types";
import { type ReadColdParams } from "@zoonk/ai/tasks/quality/lesson-cold-read";
import cases from "../../../datasets/lesson-cold-read/cases.json" with { type: "json" };

export type LessonColdReadInput = Pick<ReadColdParams, "language" | "readSoFar" | "screen">;

/** Whether a newcomer can act, and on a graded screen the option they'd reach without its key. */
export type LessonColdReadExpected = { enoughToAct: boolean; key: string | null };

/**
 * Acting screens of real situation lessons from the lesson pipeline eval, read as production reads
 * them (only the screens before, keys removed), and planted defects: an invented term the lesson
 * never explains, and a decision whose case was moved to the screen before it.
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
