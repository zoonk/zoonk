import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type StudentWritingParams,
  type StudentWritingSchema,
  readStudentWriting,
} from "@zoonk/ai/tasks/schools/read-student-writing";
import { TEST_CASES } from "./test-cases";

export type StudentWritingExpected = {
  /** A teacher's marks in the rubric's order, null for one nobody marked. Null when it can't be read. */
  levels: readonly (number | null)[] | null;
};

const FULL = 10;
const WRONG = 1;
const NEEDLESS = 5;
/** What a made-up passage or a note a teacher would have to rewrite takes off. */
const FLAW = 2;
const HALF_STEP = 0.5;
const ONE_STEP = 1;
const LONGEST_REASON = 14;
const LONGEST_NOTE = 60;

/** Words the prompt keeps out of what a student reads. */
const NOT_SAID =
  /!|\b(?:rubric|level|score|grade|great job|good job|rubrica|nível|nota|parabéns)\b/iu;

function countWords(text: string): number {
  return text.split(/\s+/u).filter(Boolean).length;
}

function listFlaws({ note, points }: StudentWritingSchema, text: string): string[] {
  return [
    points.some(({ quote }) => quote !== null && !text.includes(quote)) &&
      "a passage that isn’t there",
    NOT_SAID.test(note) && "a note that marks or cheers",
    countWords(note) > LONGEST_NOTE && "a long note",
    [note, ...points.map(({ reason }) => reason)].some((words) => words.includes("⟦")) &&
      "a mark for a name",
    points.some(({ reason }) => countWords(reason) > LONGEST_REASON) && "a long reason",
  ].filter((flaw) => flaw !== false);
}

/** How near each point is to a teacher's, then what's wrong with the words around it. */
const score: TaskScorer<StudentWritingExpected> = ({ output, testCase }) => {
  const read = JSON.parse(output) as StudentWritingSchema;
  const { text } = testCase.userInput as StudentWritingParams;
  const levels = testCase.expected?.levels ?? null;

  if (levels === null || !read.canRead) {
    const isRight = levels === null && !read.canRead;
    const missed = levels === null ? WRONG : NEEDLESS;

    return createFixedScore({
      conclusion: isRight ? "Left it to the teacher." : `Said canRead ${read.canRead}.`,
      score: isRight ? FULL : missed,
    });
  }

  const gaps = levels.flatMap((level, index) =>
    level === null ? [] : [Math.abs(level - (read.points[index]?.level ?? 0))],
  );

  const near = gaps.filter((gap) => gap <= ONE_STEP).length / gaps.length;
  const same = gaps.filter((gap) => gap <= HALF_STEP).length / gaps.length;
  const flaws = listFlaws(read, text);
  const points = Math.max(WRONG, ((near + same) / 2) * FULL - flaws.length * FLAW);

  return createFixedScore({
    conclusion: `Same as the teacher ${same}, within a step ${near}. ${flaws.join(", ")}`,
    score: points,
  });
};

export const readStudentWritingTask: Task<
  StudentWritingParams,
  StudentWritingSchema,
  StudentWritingExpected
> = {
  description: "Read a student's text before their teacher, point by point, and draft the note",
  generate: readStudentWriting,
  id: "read-student-writing",
  name: "Student writing",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "A teacher, who changes and sends it, then the student",
    reason:
      "A wrong reading costs a teacher more than none, and a careless note a student's will to write",
    waits: "Nobody: it's read between handing in and the teacher's evening",
  },
  score,
  testCases: TEST_CASES,
};
