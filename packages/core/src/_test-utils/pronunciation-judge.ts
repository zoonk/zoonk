import {
  type AssessPronunciationSchema,
  assessPronunciation,
} from "@zoonk/ai/tasks/language/assess-pronunciation";
import { expect, vi } from "vitest";

const JUDGE_LISTENS = 2;

/** The judge listens to a graded recording twice, and both listens hear `data`. */
export function judgeHears(data: AssessPronunciationSchema) {
  for (let listen = 0; listen < JUDGE_LISTENS; listen += 1) {
    vi.mocked(assessPronunciation).mockResolvedValueOnce(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Grading reads only the judge's data, not its prompts, usage or provenance.
      { data } as Awaited<ReturnType<typeof assessPronunciation>>,
    );
  }
}

/** The judge listened to one recording, twice, with these params. */
export function expectJudgedWith(params: unknown) {
  expect(vi.mocked(assessPronunciation).mock.calls).toStrictEqual(
    Array.from({ length: JUDGE_LISTENS }, () => [params]),
  );
}
