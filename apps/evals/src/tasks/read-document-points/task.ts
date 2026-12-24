import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  type DocumentPoint,
  type ReadDocumentPointsParams,
  readDocumentPoints,
} from "@zoonk/ai/tasks/teams/read-document-points";
import { z } from "zod";
import { type PointsExpected, TEST_CASES } from "./test-cases";

type Output = { points: DocumentPoint[] };

const outputSchema = z.object({
  points: z.array(z.object({ isAboutNeed: z.boolean(), page: z.int(), words: z.string() })),
});

/** A page's lines break where its PDF broke them. */
function onOneLine(text: string): string {
  return text.replaceAll(/\s+/gu, " ").toLowerCase();
}

/** What a person would have to add to the list by hand, and what they'd have to throw out of it. */
function findFlaws({ expected, output }: { expected: PointsExpected; output: Output }): string[] {
  const found = output.points.map(({ words }) => onOneLine(words));
  const rules = expected.rules.map((rule) => onOneLine(rule));

  return [
    ...rules
      .filter((rule) => found.every((words) => !words.includes(rule)))
      .map((rule) => `Lost: ${rule}`),
    ...found
      .filter((words) => rules.every((rule) => !words.includes(rule)))
      .map((words) => `Not on the list: ${words}`),
  ];
}

export const readDocumentPointsTask: Task<ReadDocumentPointsParams, Output, PointsExpected> = {
  description: "List every rule a company's document holds, in its own words",
  generate: readDocumentPoints,
  id: "read-document-points",
  name: "Read a document's rules",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The person who says yes to a course, beside the page each rule comes from",
    reason:
      "A rule that isn't listed is left out of the course and nobody is told, which is the one thing we promise can't happen",
    waits: "Whoever is making the course, while its lessons are written",
  },
  score: ({ output, testCase }) => {
    const flaws = testCase.expected
      ? findFlaws({ expected: testCase.expected, output: outputSchema.parse(JSON.parse(output)) })
      : [];

    const isLost = flaws.some((flaw) => flaw.startsWith("Lost"));

    return createFixedScore({
      conclusion: flaws.length > 0 ? flaws.join("\n") : "None",
      score: isLost ? 1 : 10,
    });
  },
  testCases: TEST_CASES,
};
