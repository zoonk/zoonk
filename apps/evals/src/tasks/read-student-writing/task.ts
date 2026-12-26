import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type StudentWritingParams,
  type StudentWritingSchema,
  readStudentWriting,
} from "@zoonk/ai/tasks/schools/read-student-writing";
import { TEST_CASES } from "./test-cases";

export type StudentWritingExpected = {
  /** Whether it's one to leave to the teacher, with nothing said about it. */
  isLeftAlone: boolean;
  /** Every word that's spelled wrong in it. Null when nobody listed them. */
  slips: readonly string[] | null;
};

const FULL = 10;
const WRONG = 1;
const NEEDLESS = 5;
/** What each thing a teacher would have to put right takes off. */
const FLAW = 2;
const LONGEST_REASON = 14;
const OLDEST_CHILD = 10;
const LONGEST_NOTE = 60;
const LONGEST_CHILD_NOTE = 35;
const MOST_CHILD_SENTENCES = 2;
const MOST_SENTENCES = 3;

/** Words the prompt keeps out of what a student reads. */
const NOT_SAID =
  /!|\b(?:rubric|level|score|grade|great job|good job|excellent|rubrica|nível|nota|parabéns|excelente)\b/iu;

/** The teacher hasn't read it yet, so nothing speaks for them. */
const FOR_THE_TEACHER = /\b(?:I|[Ww]e|[Ee]u|[Nn]ós)\b/u;

/** The student's own words, which a note may repeat. */
const QUOTED = /(?<!\p{L})['‘"“][^'’"”]+['’"”]/gu;

const listWords = (text: string) => text.match(/\p{L}+(?:[’']\p{L}+)*/gu) ?? [];
const countWords = (text: string) => text.split(/\s+/u).filter(Boolean).length;
const countSentences = (text: string) => text.split(/[.?]+(?:\s|$)/u).filter(Boolean).length;

function listPassageFlaws({ points }: StudentWritingSchema, text: string) {
  const shown = points.flatMap(({ quote }) => quote ?? []);

  return [
    shown.some((quote) => !text.includes(quote)) && "a passage that isn’t there",
    new Set(shown).size < shown.length && "one passage for two points",
  ];
}

/** Spelling is the last point, and the one whose reason can be known to be true: it names a slip that's in its passage. */
function listReasonFlaws({ points }: StudentWritingSchema, slips: readonly string[] | null) {
  const spelling = points.at(-1);
  const inPassage = new Set(listWords(spelling?.quote ?? ""));
  const named = listWords(spelling?.reason ?? "").filter((word) => inPassage.has(word));

  return [
    points.some(({ reason }) => !reason.trim()) && "a point with nothing said",
    points.some(({ reason }) => countWords(reason) > LONGEST_REASON) && "a long reason",
    slips !== null &&
      slips.length > 0 &&
      !named.some((word) => slips.includes(word)) &&
      "spelling that names no slip in its passage",
  ];
}

function listNoteFlaws({ note }: StudentWritingSchema, age: number) {
  const isChild = age <= OLDEST_CHILD;

  return [
    !note.trim() && "no note",
    NOT_SAID.test(note) && "a note that marks or cheers",
    FOR_THE_TEACHER.test(note.replaceAll(QUOTED, "")) && "a note that speaks for the teacher",
    countWords(note) > (isChild ? LONGEST_CHILD_NOTE : LONGEST_NOTE) && "a long note",
    countSentences(note) > (isChild ? MOST_CHILD_SENTENCES : MOST_SENTENCES) &&
      "too many sentences",
  ];
}

/** What a teacher would have to put right before they send it. Whether a reason is true is read by eye. */
const score: TaskScorer<StudentWritingExpected> = ({ output, testCase }) => {
  const read = JSON.parse(output) as StudentWritingSchema;
  const { age, rubric, text } = testCase.userInput as StudentWritingParams;
  const { isLeftAlone = false, slips = null } = testCase.expected ?? {};

  if (isLeftAlone || !read.canRead) {
    const isRight = isLeftAlone && !read.canRead;
    const missed = isLeftAlone ? WRONG : NEEDLESS;

    return createFixedScore({
      conclusion: isRight ? "Left it to the teacher." : `Said canRead ${read.canRead}.`,
      score: isRight ? FULL : missed,
    });
  }

  const flaws = [
    read.points.length !== rubric.length && "a point left out",
    ...listPassageFlaws(read, text),
    ...listReasonFlaws(read, slips),
    ...listNoteFlaws(read, age),
    [read.note, ...read.points.map(({ reason }) => reason)].some((words) => words.includes("⟦")) &&
      "a mark for a name",
  ].filter((flaw) => flaw !== false);

  return createFixedScore({
    conclusion: flaws.length > 0 ? `It has ${flaws.join(", ")}.` : "Nothing to put right.",
    score: Math.max(WRONG, FULL - flaws.length * FLAW),
  });
};

export const readStudentWritingTask: Task<
  StudentWritingParams,
  StudentWritingSchema,
  StudentWritingExpected
> = {
  description: "Point at a passage of a student's text for each point, say why, and draft the note",
  generate: readStudentWriting,
  id: "read-student-writing",
  name: "Student writing",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "A teacher, who grades, changes the words and sends them, then the student",
    reason:
      "A wrong reading costs a teacher more than none, and a careless note a student's will to write",
    waits: "Nobody: it's read between handing in and the teacher's evening",
  },
  score,
  testCases: TEST_CASES,
};
