import { describe, expect, it } from "vitest";
import { toChoicesOfCase } from "../../_test-utils/case-choices";
import { getCaseMeters, getCaseProgress, gradeCasePath } from "../simulations/chapter-case-run";
import { listCasePaths, validateChapterCase } from "../simulations/chapter-case-validate";
import { type ChapterCase, caseContentSchema } from "../steps/contract/chapter-case-content";
import { type SituationChoice } from "../steps/contract/simulation-content";
import { type ChallengeGraph, toChapterCase } from "./challenge-case";
import oldWalk from "./golden/old-walk.json";

type OldPath = {
  choiceIds: string[];
  ending: string;
  isCorrect: boolean;
  meters: number[];
  score: number;
};

/** Each challenge before its step was converted, with every path as the old graph walk scored it. */
const recorded = oldWalk as unknown as Record<string, { input: ChallengeGraph; paths: OldPath[] }>;

function newPath(value: ChapterCase, choices: SituationChoice[]) {
  const graded = gradeCasePath(value, choices);

  return {
    choiceIds: choices.map((choice) => choice.move),
    ending: graded?.outcome.id,
    isCorrect: graded?.isCorrect,
    meters: getCaseMeters(value, choices).map((meter) => meter.value),
    score: graded?.score,
  };
}

describe("converting a stored challenge into a chapter case", () => {
  it.each(Object.entries(recorded))(
    "%s: every path keeps its ending, score and meters",
    (_name, { input, paths }) => {
      const value = caseContentSchema.parse({
        case: toChapterCase(input),
        screen: { kind: "case" },
      }).case;

      expect(validateChapterCase(value)).toStrictEqual([]);
      expect(listCasePaths(value).paths).toHaveLength(paths.length);

      const played = paths.map((path) => {
        const choices = toChoicesOfCase(value, path.choiceIds);
        return choices && newPath(value, choices);
      });

      expect(played).toStrictEqual(paths);
    },
  );

  it("refuses a move the case doesn't offer at that beat", () => {
    const { input } = recorded.fixture ?? { input: null };
    const value = input && toChapterCase(input);

    expect(value && toChoicesOfCase(value, ["no-such-move"])).toBeNull();
    expect(value && getCaseProgress(value, [])).toMatchObject({ status: "deciding" });
  });
});
