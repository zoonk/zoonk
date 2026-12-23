import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  type LineRewrite,
  type RewriteLessonLineParams,
  rewriteLessonLine,
} from "@zoonk/ai/tasks/brands/rewrite-lesson-line";
import { z } from "zod";
import { type LineExpected, TEST_CASES } from "./test-cases";

const inputSchema = z.object({ line: z.string() });
const outputSchema = z.object({ fits: z.boolean(), text: z.string() });

/** What someone who asked for this change would send back. */
function findFlaws({
  expected: { contains = [], exact, fits, lacks = [], maxShare },
  line,
  rewrite,
}: {
  expected: LineExpected;
  line: string;
  rewrite: LineRewrite;
}): string[] {
  const { text } = rewrite;

  return [
    rewrite.fits !== fits && (fits ? "Refused a change it could make" : "Took another request"),
    exact !== undefined && text !== exact && "Changed more, or less, than it was asked",
    fits && text === line && "Changed nothing",
    contains.some((words) => !text.includes(words)) && "Lost what it had to say",
    lacks.some((words) => text.includes(words)) && "Says what it shouldn't",
    /\p{Extended_Pictographic}/u.test(text) && "Added an emoji",
    maxShare !== undefined && text.length > line.length * maxShare && "Too long",
  ].filter((flaw) => typeof flaw === "string");
}

export const rewriteLessonLineTask: Task<RewriteLessonLineParams, LineRewrite, LineExpected> = {
  description: "Write one line of a company's lesson again, the way its team asked",
  generate: rewriteLessonLine,
  id: "rewrite-lesson-line",
  name: "Rewrite a lesson line",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A company's team, then everyone who takes the lesson",
    reason: "A line that says more or less than asked costs the person a rewrite of their own",
    waits: "The person who asked, watching the line",
  },
  score: ({ output, testCase }) => {
    const flaws = testCase.expected
      ? findFlaws({
          expected: testCase.expected,
          line: inputSchema.parse(testCase.userInput).line,
          rewrite: outputSchema.parse(JSON.parse(output)),
        })
      : [];

    return createFixedScore({
      conclusion: flaws.length > 0 ? flaws.join(". ") : "None",
      score: flaws.length > 0 ? 1 : 10,
    });
  },
  testCases: TEST_CASES,
};
