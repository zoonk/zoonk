import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  type PlaceDocumentPointsParams,
  type PlacedPoint,
  placeDocumentPoints,
} from "@zoonk/ai/tasks/teams/place-document-points";
import { z } from "zod";
import { type PlacedExpected, TEST_CASES } from "./test-cases";

type Output = { points: PlacedPoint[] };

const outputSchema = z.object({ points: z.array(z.looseObject({ state: z.string() })) });

/** Both ways it can be wrong: a rule that's gone and nobody is told, and a taught rule somebody is asked about. */
function findFlaws({
  expected: { missing, rules },
  output,
}: {
  expected: PlacedExpected;
  output: string;
}): string[] {
  const { points } = outputSchema.parse(JSON.parse(output));

  return rules.flatMap((rule, index) => {
    const isSaidMissing = points[index]?.state === "missing";

    if (isSaidMissing === missing.includes(index)) {
      return [];
    }

    return `${isSaidMissing ? "Invented" : "Not found"}: ${rule.replaceAll(/\s+/gu, " ")}`;
  });
}

export const placeDocumentPointsTask: Task<PlaceDocumentPointsParams, Output, PlacedExpected> = {
  description: "Find which rules of a company's documents its course leaves out",
  generate: placeDocumentPoints,
  id: "place-document-points",
  name: "Find what a course leaves out",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The person who says yes to a course, who settles every rule it leaves out",
    reason:
      "A rule called taught that isn't reaches a whole team as if nothing were missing, and a false alarm costs that person a minute",
    waits: "Whoever is making the course, after its lessons are written",
  },
  score: ({ output, testCase }) => {
    const flaws = testCase.expected ? findFlaws({ expected: testCase.expected, output }) : [];
    const isLost = flaws.some((flaw) => flaw.startsWith("Not found"));

    return createFixedScore({
      conclusion: flaws.length > 0 ? flaws.join("\n") : "None",
      score: isLost ? 1 : 10 - Math.min(flaws.length, 4),
    });
  },
  testCases: TEST_CASES,
};
