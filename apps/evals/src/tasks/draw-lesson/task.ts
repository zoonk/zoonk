import { type CodeCheckResult, type Task, type TestCase } from "@/lib/types";
import { type DrawLessonParams, drawLesson } from "@zoonk/ai/tasks/drawn-lesson/draw-lesson";
import { readDraft } from "@zoonk/ai/tasks/drawn-lesson/drawing-plan";
import { type LessonBrief } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { recordDrawing } from "@zoonk/core/library/drawings/program/record-drawing";
import { DRAWN_LESSONS, toDrawnBrief } from "./drawn-lessons";
import internalMigration from "./internal-migration.json";

type DrawLessonOutput = { answer: string };

const CHECKS = 3;
const MAP_CASE = "pt-internal-migration";

/** A lesson about a story: its characters are asked for by name, never as "boy wizard". */
const STORY_BRIEF: LessonBrief = {
  country: null,
  courseTitle: "Harry Potter",
  facts: [
    "Harry, Ron and Hermione are students of Gryffindor house at Hogwarts.",
    "At the welcome feast the Sorting Hat places each new student in one of four houses.",
    "The Sorting Hat considers Slytherin for Harry, and takes his own choice into account.",
  ],
  goal: "Tell what the Sorting Hat weighs when it places a student, and why Harry ends up in Gryffindor.",
  language: "en",
  learner:
    "Wants to know the story and its characters, and hasn't read the books or seen the films.",
  level: "beginner",
  made: "drawing",
  ownPictures: true,
  practice: { does: "", tool: null },
  title: "How the Sorting Hat chooses",
};

/** Whether it runs and does what its plan says. What it looks like takes a person or a model with eyes. */
async function checkDrawing({
  output,
  testCase,
}: {
  output: string;
  testCase: TestCase;
}): Promise<CodeCheckResult> {
  const { answer } = JSON.parse(output) as DrawLessonOutput;
  const draft = readDraft(answer);

  if (!draft) {
    return { passed: 0, problems: ["the plan or the program is missing"], total: CHECKS };
  }

  const { cases, problems: broken } = await recordDrawing(draft.program);

  const problems = [
    ...broken,
    ...(cases.length === draft.plan.cases.length
      ? []
      : [`${String(cases.length)} cases drawn, ${String(draft.plan.cases.length)} planned`]),
    ...(testCase.id === MAP_CASE && !draft.program.includes("<Land")
      ? ["its map isn't drawn from real map data"]
      : []),
  ];

  return { passed: Math.max(1, CHECKS - problems.length), problems, total: CHECKS };
}

export const drawLessonTask: Task<Pick<DrawLessonParams, "brief">, DrawLessonOutput> = {
  codeChecks: checkDrawing,
  criteria: [
    {
      expectations:
        "Somebody new to the subject sees what happens and why without reading a word: the thing itself is drawn, each case ends in a picture that's clearly different, and what decides it is what moves or lights up. Nothing overlaps, sits outside its panel or is too small to read on a phone. A picture that needs its caption, or whose cases look alike, teaches nothing.",
      id: "picture",
      label: "The picture teaches it",
    },
    {
      expectations:
        "Every number, order, position and result it draws is right, in every place a learner can reach, not only in the cases it plans.",
      id: "accuracy",
      label: "Accuracy",
    },
  ],
  description: "Draw the one moving picture a lesson is taught on, as a small program",
  generate: async (input) => {
    const { text, ...call } = await drawLesson({ ...input, libraryInput: true });
    return { ...call, data: { answer: text } };
  },
  id: "draw-lesson",
  name: "Lesson drawing",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner looks at it on almost every screen of the lesson",
    reason: "It's the only drawing of a lesson many people share, and nobody picks among several",
    waits: "A learner may be waiting for the lesson",
  },
  testCases: [
    ...DRAWN_LESSONS.map(({ brief, id }) => ({ id, userInput: { brief } })),
    // Its first drawing had a Brazil made up from memory: the places have to be the kit's `Land`.
    {
      id: MAP_CASE,
      userInput: {
        brief: toDrawnBrief(internalMigration as Omit<LessonBrief, "made" | "practice">),
      },
    },
    { id: "en-story-characters", userInput: { brief: STORY_BRIEF } },
  ],
};
