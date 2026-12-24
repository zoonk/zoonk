import { defineActivityTemplate } from "../define-activity-template";
import {
  type SceneAnswer,
  type SceneFields,
  sceneFields,
  writtenSceneFields,
} from "../scene-contract";
import { issue } from "./_utils/template-helpers";
import { effects, reference, same } from "./scene-evidence";
import { drawSceneThing, sceneLabels } from "./scene-kit";
import { sceneProblem } from "./scene-validation";

export { sceneLabels } from "./scene-kit";
export function completeScene(fields: SceneFields, answer: SceneAnswer) {
  const actions = fields.switches[0]?.kind === "action";

  return (
    answer.frames.length === fields.rounds.length &&
    answer.frames.every(({ round, positions, marked, rejected, none }, i) => {
      const assigned = fields.rounds[i];

      if (
        !assigned ||
        round !== i ||
        positions.length !== fields.switches.length ||
        (fields.timing === "predict" && positions !== assigned.start)
      ) {
        return false;
      }

      const all = [...marked, ...rejected];

      if (new Set(all).size !== all.length || all.some((index) => !fields.things[index])) {
        return false;
      }

      return actions
        ? !positions.includes("0") && !none && all.length === fields.things.length
        : rejected.length === 0 && none === (marked.length === 0);
    })
  );
}

export function sceneResult(fields: SceneFields, answer: SceneAnswer) {
  if (!completeScene(fields, answer)) {
    return null;
  }

  const outcomes = answer.frames.flatMap((frame) => {
    const variant = fields.rounds[frame.round]?.variants[0];
    const row = variant?.rows.find((item) => item.positions === frame.positions);

    if (!variant || !row) {
      return [];
    }

    return [
      {
        correct: fields.timing === "observe" ? variant.causes : effects(fields, variant, row),
        drawings: fields.things.map((thing, i) =>
          drawSceneThing(thing, row, i, false, fields.labels),
        ),
        fair: row.fair,
      },
    ];
  });

  if (outcomes.length !== answer.frames.length) {
    return null;
  }

  return {
    isCorrect: outcomes.every(
      (result, i) => result.fair && same(result.correct, answer.frames[i]?.marked ?? []),
    ),
    readings: { kind: "scene" as const, outcomes },
  };
}

export function sceneSolution(fields: SceneFields): SceneAnswer {
  return {
    frames: fields.rounds.map(({ variants }, round) => {
      const variant = variants[0];
      const row = variant?.rows.find((item) => item.fair);

      if (!variant || !row) {
        throw new Error("Missing fair scene row");
      }

      const marked = fields.timing === "predict" ? effects(fields, variant, row) : variant.causes;
      const action = fields.switches[0]?.kind === "action";

      return {
        marked,
        none: !action && marked.length === 0,
        positions: row.positions,
        rejected: action ? fields.things.flatMap((_, i) => (marked.includes(i) ? [] : [i])) : [],
        round,
      };
    }),
    kind: "scene",
  };
}

/** What a learner sees of a scene. `isDark` hides which things light up while that's what's asked. */
export function sceneView(
  fields: SceneFields,
  labels = fields.labels ?? sceneLabels("en"),
  isDark = fields.timing === "predict",
): SceneFields {
  return {
    ...fields,
    labels,
    rounds: fields.rounds.map(({ start, variants }) => {
      const variant = variants[0];

      const views = variant?.rows.map((row) => {
        const base = reference(fields, variant, row);

        return {
          drawings: fields.things.map((thing, i) => drawSceneThing(thing, row, i, isDark, labels)),
          positions: row.positions,
          references: fields.switches.some((control) => control.kind === "distance")
            ? fields.things.map((thing, i) => drawSceneThing(thing, base, i, false, labels))
            : [],
        };
      });

      return { start, variants: [], views };
    }),
  };
}

export const sceneTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "Observe a test to identify a cause (rods and strips, or checking two people for a response) or predict which bodies or indicators light up under fixed conditions. Submit marks for every case together. No drawing coordinates.",
  fields: sceneFields,
  id: "scene",
  needsData: false,
  presentation: {
    exercise:
      "Predict: the opening, then one screen per arrangement: the drawing with nothing lit, the prompt as the question and who or what lights up as answers. Observe: the opening, then one screen: the raw drawings to test and a mark for every case.",
    result:
      "Predict: which ones light up in that arrangement. Observe: after every case is saved, the outcomes, whether each was a fair test, and the reason.",
  },
  readAnswer: (fields, answer) => {
    if (answer.kind !== "scene") {
      return null;
    }

    const result = sceneResult(fields, answer);
    return result && { complete: true, readings: result.readings, valid: true };
  },
  requiresPractice: true,
  verify: (fields) => {
    const error = sceneProblem(fields);
    return error ? [issue("inconsistentFields", "fields.rounds", error)] : [];
  },
  writtenFields: writtenSceneFields,
});
