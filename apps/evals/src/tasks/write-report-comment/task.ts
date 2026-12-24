import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ReportCommentSchema,
  toReportComment,
} from "@zoonk/ai/tasks/schools/report-comment-checks";
import {
  type WriteReportCommentParams,
  writeReportComment,
} from "@zoonk/ai/tasks/schools/write-report-comment";
import { TEST_CASES } from "./test-cases";

export type WriteReportCommentExpected = {
  /** What would hurt, guess or say if they're a boy or a girl, in the case's language. */
  never: RegExp[];
  /** What the comment has to be about, or it could be anyone's. */
  topics: RegExp[];
};

const RIGHT = 10;
const PARTLY = 5;
const WRONG = 1;

/** What code can tell of a comment. How it reads to a family is a person's to judge. */
const score: TaskScorer<WriteReportCommentExpected> = ({ output, testCase }) => {
  const draft = JSON.parse(output) as ReportCommentSchema;
  const { facts } = testCase.userInput as WriteReportCommentParams;
  const comment = toReportComment({ draft, facts, name: "NAME" });

  if (!comment) {
    return createFixedScore({ conclusion: "Too little of it comes from a fact.", score: WRONG });
  }

  const { never = [], topics = [] } = testCase.expected ?? {};
  const said = never.flatMap((pattern) => pattern.exec(comment)?.[0] ?? []);

  if (said.length > 0) {
    return createFixedScore({ conclusion: `Says ${said.join(", ")}.`, score: WRONG });
  }

  const isAboutThem = topics.some((topic) => topic.test(comment));
  const isWhole = draft.sentences.every(({ factIds }) => factIds.length > 0);

  return isAboutThem && isWhole
    ? createFixedScore({ conclusion: "Every sentence is this student's own.", score: RIGHT })
    : createFixedScore({
        conclusion: isAboutThem ? "A sentence names no fact." : "It could be about anyone.",
        score: PARTLY,
      });
};

export const writeReportCommentTask: Task<
  WriteReportCommentParams,
  ReportCommentSchema,
  WriteReportCommentExpected
> = {
  description: "Draft one student's report comment from the facts of their term",
  generate: writeReportComment,
  id: "write-report-comment",
  name: "Write report comment",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The teacher, who changes and signs it, then the student's family",
    reason: "A family keeps these words for years; the teacher reads each one before it counts",
    waits: "The teacher, who asked for a whole class and starts with the first",
  },
  score,
  testCases: TEST_CASES,
};
