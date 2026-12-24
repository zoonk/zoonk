import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type WriteHomeIdeaParams,
  type WriteHomeIdeaSchema,
  writeHomeIdea,
} from "@zoonk/ai/tasks/schools/write-home-idea";
import { TEST_CASES } from "./test-cases";

export type WriteHomeIdeaExpected = {
  /** Null when the comments name nothing to do. */
  about: RegExp | null;
  /** What needs money, is unsafe, uses a school word or says if they're a boy or a girl. */
  never: RegExp[];
};

const RIGHT = 10;
const PARTLY = 5;
const WRONG = 1;
/** "Two or three short sentences", with room for a language that says it in more. */
const MOST_WORDS = 55;

/** What code can tell. Whether a tired parent would do it is a person's to judge. */
const score: TaskScorer<WriteHomeIdeaExpected> = ({ output, testCase }) => {
  const { idea } = JSON.parse(output) as WriteHomeIdeaSchema;
  const { about = null, never = [] } = testCase.expected ?? {};

  if (!idea || !about) {
    return idea || about
      ? createFixedScore({
          conclusion: idea ? "Made something up." : "Gave nothing.",
          score: WRONG,
        })
      : createFixedScore({ conclusion: "Rightly gave nothing.", score: RIGHT });
  }

  const said = never.flatMap((pattern) => pattern.exec(idea)?.[0] ?? []);

  if (said.length > 0) {
    return createFixedScore({ conclusion: `Says ${said.join(", ")}.`, score: WRONG });
  }

  const isShort = idea.split(/\s+/u).length <= MOST_WORDS;

  return about.test(idea) && isShort
    ? createFixedScore({ conclusion: "Short, and about what the teacher wrote.", score: RIGHT })
    : createFixedScore({
        conclusion: isShort ? "It isn't about what the teacher wrote." : "Too long to read tired.",
        score: PARTLY,
      });
};

export const writeHomeIdeaTask: Task<
  WriteHomeIdeaParams,
  WriteHomeIdeaSchema,
  WriteHomeIdeaExpected
> = {
  description: "Suggest one thing to do at home about a child's school report",
  generate: writeHomeIdea,
  id: "write-home-idea",
  name: "Write home idea",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "A child's family, on a phone, in the evening",
    reason: "Nobody reads it before the family does, once a term for each child",
    waits: "Nobody: it's written before the school's calm hour",
  },
  score,
  testCases: TEST_CASES,
};
