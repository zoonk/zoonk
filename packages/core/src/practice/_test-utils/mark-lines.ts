import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import {
  NO_MARKS,
  type PracticeDanger,
  type PracticeMarks,
} from "@zoonk/ai/tasks/practice/practice-marks";
import { taskResult } from "@zoonk/testing/task-result";
import { vi } from "vitest";

/** The model says this of each line, and nothing of any other. The test file mocks the task. */
export function markLines(
  marks: ReadonlyMap<string, Partial<PracticeMarks> & { danger?: PracticeDanger }>,
): void {
  vi.mocked(markPracticeLine).mockImplementation(async ({ line }) => {
    const { danger = null, ...said } = marks.get(line) ?? {};

    return taskResult({ danger, marks: { ...NO_MARKS, ...said } });
  });
}
