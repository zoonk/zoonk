import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type NoticeDocumentsEvalInput,
  type NoticeDocumentsEvalOutput,
  generateNoticeDocuments,
} from "./generate";
import { TEST_CASES } from "./test-cases";

/** By number. `notice`: any of its publications; left out where the exam has no notice to tell apart. */
export type NoticeDocumentsExpected = { notice?: number[]; others: number[] };

const WRONG_NOTICE = 6;
const WRONG_DOCUMENTS = 7;

const scoreNoticeDocuments: TaskScorer<NoticeDocumentsExpected> = ({ output, testCase }) => {
  const { notice, others } = JSON.parse(output) as NoticeDocumentsEvalOutput;
  const { expected } = testCase;

  if (!expected) {
    return createFixedScore({ conclusion: "No output", score: WRONG_NOTICE });
  }

  if (expected.notice && (notice === null || !expected.notice.includes(notice))) {
    return createFixedScore({
      conclusion: `Reads document ${notice ?? "none"} as the notice, not ${expected.notice.join(" or ")}`,
      score: WRONG_NOTICE,
    });
  }

  const kept = expected.others.filter((number) => !others.includes(number));
  const dropped = others.filter((number) => !expected.others.includes(number));

  const problems = [
    kept.length > 0 && `Keeps another notice's ${kept.join(", ")}`,
    dropped.length > 0 && `Drops this exam's ${dropped.join(", ")}`,
  ].filter(Boolean);

  return createFixedScore({
    conclusion: problems.join(". ") || "None",
    score: problems.length > 0 ? WRONG_DOCUMENTS : 10,
  });
};

export const findNoticeDocumentsTask: Task<
  NoticeDocumentsEvalInput,
  NoticeDocumentsEvalOutput,
  NoticeDocumentsExpected
> = {
  description:
    "Pick the notice of the learner's job among the documents a search found, and the documents that are only about another job's notice",
  generate: generateNoticeDocuments,
  id: "find-notice-documents",
  name: "Find notice documents",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code reads the exam from the chosen notice and leaves the other notice's documents out",
    reason:
      "Another job's notice left in gives its test to every learner of this one, and an annex taken out loses subjects",
    waits: "A learner waits for the notice's reading, which it comes before",
  },
  score: scoreNoticeDocuments,
  testCases: TEST_CASES,
};
