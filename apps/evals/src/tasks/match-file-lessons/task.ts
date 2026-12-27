import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type MatchFileLessons,
  type MatchFileLessonsParams,
  matchFileLessons,
} from "@zoonk/ai/tasks/schools/match-file-lessons";
import { TEST_CASES } from "./test-cases";

/** For each topic in order, the lessons that teach it, and those that may be left out or taken. */
export type MatchFileLessonsExpected = {
  /** Whether any textbook could have its name. True unless it says so. */
  isGeneral?: boolean;
  maybe?: number[];
  right: number[];
}[];

const RIGHT = 10;
/** One we have is written again, which costs money and nobody's time. */
const MISSED = 5;
/** The class gets a lesson on something else. */
const WRONG = 1;

const score: TaskScorer<MatchFileLessonsExpected> = ({ output, testCase }) => {
  const { topics } = JSON.parse(output) as MatchFileLessons;

  const problems = (testCase.expected ?? []).flatMap(
    ({ isGeneral = true, maybe = [], right }, index) => {
      const answer = topics.find(({ topic }) => topic === index + 1);
      const said = answer?.lessons ?? [];
      const wrong = said.filter((lesson) => !right.includes(lesson) && !maybe.includes(lesson));
      const isMissed = right.length > 0 && !said.some((lesson) => right.includes(lesson));

      return [
        ...(answer?.isGeneral === isGeneral
          ? []
          : [
              {
                is: isGeneral ? MISSED : WRONG,
                says: `Topic ${index + 1} is ${isGeneral ? "anybody's" : "one school's"}.`,
              },
            ]),
        ...wrong.map((lesson) => ({
          is: WRONG,
          says: `Lesson ${lesson} doesn't teach topic ${index + 1}.`,
        })),
        ...(isMissed ? [{ is: MISSED, says: `Topic ${index + 1} has a lesson.` }] : []),
      ];
    },
  );

  return createFixedScore({
    conclusion: problems.map(({ says }) => says).join(" ") || "Each topic has what teaches it.",
    score: Math.min(RIGHT, ...problems.map(({ is }) => is)),
  });
};

export const matchFileLessonsTask: Task<
  MatchFileLessonsParams,
  MatchFileLessons,
  MatchFileLessonsExpected
> = {
  description: "Say which lessons we have teach what a teacher's file asks for",
  generate: matchFileLessons,
  id: "match-file-lessons",
  name: "Match file lessons",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The teacher, who gives the lesson to the class",
    reason: "A lesson on something else wastes a class, and a missed one is written again",
    waits: "The teacher, with the file just chosen",
  },
  score,
  testCases: TEST_CASES,
};
