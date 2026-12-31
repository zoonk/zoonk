import { describe, expect, it } from "vitest";
import stagesFixtures from "../../../fixtures/goal-stages.json";
import learnFixtures from "../../../fixtures/learn.json";
import pickedFixtures from "../../../fixtures/picked-stage.json";
import { goalStagesSchema } from "../../plans/stage-contract";
import { learnViewSchema, pickedStageSchema } from "./learn-contract";

describe("learn fixtures", () => {
  it.each(Object.entries(learnFixtures))(
    "keeps what %s says of the path together",
    (_, fixture) => {
      const { cover, finished, next, progress, road, stage } = learnViewSchema.parse(fixture);
      const mark = road?.stages.find(({ id }) => id === stage?.id);

      expect(next === null).toBe(cover === "finished" || cover === "rebuild");
      expect(finished !== null).toBe(cover === "finished");
      expect(road?.current?.id ?? null).toBe(stage?.id ?? null);
      expect(mark?.title).toBe(road ? stage?.title : undefined);
      expect(mark?.closer).toStrictEqual(road ? stage?.closer : undefined);
      expect(progress?.value ?? 0).toBeCloseTo((progress?.done ?? 0) / (progress?.total ?? 1), 3);
    },
  );
});

describe("goal stages fixtures", () => {
  it.each(Object.entries(stagesFixtures))("numbers %s without a gap", (_, fixture) => {
    const read = goalStagesSchema.parse(fixture);

    expect(read).toStrictEqual(fixture);

    expect(
      read.stages.map(({ number }, index) => number - (read.stages[index - 1]?.lastNumber ?? 0)),
    ).toStrictEqual(read.stages.map(() => 1));
  });
});

describe("picked stage fixtures", () => {
  it.each(Object.entries(pickedFixtures))("parses %s", (_, fixture) => {
    expect(pickedStageSchema.parse(fixture)).toStrictEqual(fixture);
  });
});
