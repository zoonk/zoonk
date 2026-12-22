import { sceneFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { type SceneAnswer, sceneFields } from "./scene-contract";
import { sceneResult, sceneView } from "./templates/scene";
import { sceneLabels } from "./templates/scene-kit";
import { validateActivity } from "./validate-activity";

function frame(positions: string, marked: number[], round = 0) {
  return { marked, none: marked.length === 0, positions, rejected: [] as number[], round };
}

function answer(...frames: SceneAnswer["frames"]): SceneAnswer {
  return { frames, kind: "scene" };
}

describe("scene", () => {
  it.each(Object.entries(sceneFixtures))("can publish %s", (_, fixture) =>
    expect(validateActivity(fixture)).toMatchObject({ ok: true }),
  );

  it("keeps predictions hidden, requires each assigned case once and distinguishes none from untouched", () => {
    const fields = sceneFields.parse(sceneFixtures.light.fields);
    const view = sceneView(fields, sceneLabels("pt"));

    expect(view.rounds[0]?.views?.[0]?.drawings).toStrictEqual(
      view.rounds[1]?.views?.[0]?.drawings,
    );

    expect(JSON.stringify(view)).not.toMatch(/fair|causes|states/u);

    const first = frame("0", [0]);
    const second = frame("1", [0, 1], 1);

    expect(sceneResult(fields, answer(first, second))?.isCorrect).toBe(true);
    expect(sceneResult(fields, answer(first))).toBeNull();
    expect(sceneResult(fields, answer(first, { ...second, positions: "0" }))).toBeNull();
    expect(sceneResult(fields, answer(first, first))).toBeNull();
    expect(sceneResult(fields, answer({ ...first, marked: [] }, second))).toBeNull();
    expect(sceneResult(fields, answer(frame("0", []), second))?.isCorrect).toBe(false);
  });

  it("rejects a lit Moon behind the barrier and a reaction before the check", () => {
    const light = structuredClone(sceneFixtures.light);
    light.fields.rounds[0]!.variants[0]!.rows[0]!.states = [0, 1];

    expect(validateActivity(light).ok).toBe(false);

    const response = structuredClone(sceneFixtures.response);
    response.fields.rounds[0]!.variants[0]!.rows[0]!.states = [1, 0];

    expect(validateActivity(response).ok).toBe(false);
  });

  it("rejects a resting person's answer and grades the two decisions independently", () => {
    const fields = sceneFields.parse(sceneFixtures.response.fields);
    const first = { ...frame("10", [0]), rejected: [1] };

    expect(sceneResult(fields, answer(first))).toBeNull();
    expect(sceneResult(fields, answer({ ...first, positions: "11" }))?.isCorrect).toBe(true);
  });

  it("grades the selected variant and rejects an unfair test even for the charged rod", () => {
    const fields = sceneFields.parse(sceneFixtures.rods.fields);

    expect(sceneResult(fields, answer(frame("01", [0])))?.isCorrect).toBe(true);
    expect(sceneResult(fields, answer(frame("11", [0])))?.isCorrect).toBe(false);

    fields.rounds[0]?.variants.reverse();

    expect(sceneResult(fields, answer(frame("01", [1])))?.isCorrect).toBe(true);
  });

  it.each(["unchanged", "unfair", "missing", "duplicate", "shortcut", "step", "tie", "unknown"])(
    "blocks a broken evidence table: %s",
    (fault) => {
      const fixture = structuredClone(sceneFixtures.rods);
      const variants = fixture.fields.rounds[0]!.variants;
      const rows = variants[0]!.rows;

      if (fault === "unchanged") {
        rows[1]!.states = [0, 1];
      }

      if (fault === "unfair") {
        rows[3]!.states = [3, 2];
      }

      if (fault === "missing") {
        rows.pop();
      }

      if (fault === "duplicate") {
        rows[3]!.positions = "10";
      }

      if (fault === "shortcut") {
        variants.pop();
      }

      if (fault === "step") {
        variants[1]!.rows[1]!.states = [0, 3];
      }

      if (fault === "tie") {
        rows[1]!.states = [2, 1];
        variants[1]!.rows[1]!.states = [0, 3];
      }

      if (fault === "unknown") {
        rows[1]!.states = [9, 1];
      }

      expect(validateActivity(fixture).ok).toBe(false);
    },
  );
});
