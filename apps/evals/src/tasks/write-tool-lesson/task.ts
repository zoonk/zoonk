import { type CodeCheckResult, type Task, type TestCase } from "@/lib/types";
import { type LessonBrief } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { writeToolLesson } from "@zoonk/ai/tasks/tool-lesson/write-tool-lesson";
import { describeLessonTool } from "@zoonk/core/library/tool-lessons/lesson-tools";
import { checkToolWords } from "@zoonk/core/library/tool-lessons/make-tool-lesson";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import lessons from "./tool-lessons.json";

type ToolLessonCase = { brief: LessonBrief; expectations?: string; id: string };

/**
 * What the app's own brief said of nine lessons (27 Dec 2026), the last one after its drawing failed,
 * then two whose words name a thing that shares its name with another.
 */
const TOOL_LESSONS = lessons as ToolLessonCase[];

const CHECKS = 10;

/** The check every lesson passes before it's saved: its programs, queries and sounds really run. */
async function checkWritten({
  output,
  testCase,
}: {
  output: string;
  testCase: TestCase;
}): Promise<CodeCheckResult> {
  const lesson = TOOL_LESSONS.find(({ id }) => id === testCase.id);

  if (!lesson) {
    throw new Error(`There's no tool lesson called ${testCase.id}`);
  }

  const { brief } = lesson;

  const { problems } = await checkToolWords({
    answer: JSON.parse(output),
    brief,
    tool: brief.practice.tool,
  });

  const all = [...problems.broken, ...problems.weak];

  return {
    blockingProblems: problems.broken,
    passed: Math.max(0, CHECKS - all.length),
    problems: all,
    total: CHECKS,
  };
}

export const writeToolLessonTask: Task<{ brief: LessonBrief }, unknown> = {
  codeChecks: checkWritten,
  criteria: [
    PLAIN_LANGUAGE_CRITERION,
    {
      expectations:
        "It holds the learner's hand: what it is, what it's for, the one thing to know first, then it's seen done, changing one thing at a time and saying why it came out that way. No screen says again what another said. A screen that asks for something nobody showed yet loses them.",
      id: "steps",
      label: "One step at a time",
    },
    {
      expectations:
        "They do the skill itself, two to four times on the same tool. Each try gives less help than the last and has something new to work out, not the last one with another word or number in it. Neither its words nor its hints give the answer away, and a miss says the one thing to change.",
      id: "tries",
      label: "Tries that teach",
    },
  ],
  description: "Write a whole lesson that's practiced on one tool, or on questions when none fits",
  generate: async ({ brief }) => {
    const { written, ...call } = await writeToolLesson({
      brief,
      libraryInput: true,
      tool: describeLessonTool(brief.practice.tool),
    });

    return { ...call, data: written };
  },
  id: "write-tool-lesson",
  name: "Tool lesson",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner reads it and does it",
    reason: "Shared lessons spread a pricier model's cost over many readers",
    waits: "A learner may be waiting for the lesson",
  },
  requiresAnswerKeyCheck: true,
  testCases: TOOL_LESSONS.map(({ brief, expectations, id }) => ({
    expectations,
    id,
    language: brief.language,
    userInput: { brief },
  })),
};
