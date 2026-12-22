import {
  type GradedStepAnswer,
  gradeStepAnswer,
} from "@zoonk/core/lesson-player/grade-step-answer";
import { getScreenPicture } from "@zoonk/core/lesson-player/picture-policy";
import { getActivityAnswerRules } from "@zoonk/core/library/activities/activity-answers";
import {
  getActivityExpected,
  getExploreExpected,
} from "@zoonk/core/library/activities/activity-expected";
import {
  activityContentSchema,
  getActivityTemplate,
  isExploreTemplate,
  showAssignment,
} from "@zoonk/core/library/activities/activity-templates";
import { getBaseMapView } from "@zoonk/core/library/activities/base-maps/base-map-view";
import { exploreActivitySchema } from "@zoonk/core/library/activities/explore-activity-schema";
import {
  sceneLabels,
  sceneResult,
  sceneSolution,
  sceneView,
} from "@zoonk/core/library/activities/templates/scene";
import { missedActivity } from "@zoonk/player/preview/activity-answers";
import {
  activityContentFixtures,
  engineModeFixtures,
  programInputFixtures,
} from "@zoonk/testing/fixtures/activity-contents";

export const ACTIVITY_FIXTURES_FILE = new URL(
  "../../core/lesson/src/testFixtures/resources/activity-fixtures.json",
  import.meta.url,
);

function missedResult({ correctAnswer, feedback, readings }: GradedStepAnswer) {
  return { correctAnswer, feedback, ...(readings?.kind === "setup" && { readings }) };
}

/** Main's activity fixtures, as the API sends them: with core's expected end state, answer rules (rounding and minimum tolerance), value and screen picture, the miss main's board sweep checks and core's grade of it, a map activity's base map, and, for a template an explanation can explore, its explore's end state and picture. */
export async function activityFixtures() {
  const modes = Object.entries(engineModeFixtures).flatMap(([template, byMode]) =>
    Object.entries(byMode).map(([mode, fixture]) => [`${template}.${mode}`, fixture] as const),
  );

  const reading = Object.entries(programInputFixtures).map(
    ([template, fixture]) => [`${template}.input`, fixture] as const,
  );

  const entries = await Promise.all(
    [...Object.entries(activityContentFixtures), ...modes, ...reading].map(
      async ([name, fixture]) => {
        const content = activityContentSchema.parse(fixture);

        const value =
          getActivityTemplate(content.template)?.computeValue(content.fields, {
            inputs: {},
            output: null,
          }) ?? null;

        const explore = isExploreTemplate(content.template)
          ? exploreActivitySchema.parse({
              data: content.data,
              fields: content.fields,
              template: content.template,
            })
          : null;

        const rules = getActivityAnswerRules(content);
        const sampleMiss = missedActivity(content);
        const places = rules.roundedAnswer?.places;

        const missed =
          sampleMiss?.kind === "numeric" && typeof places === "number"
            ? { ...sampleMiss, value: Number(sampleMiss.value.toFixed(places)) }
            : sampleMiss;

        const missedCheck =
          missed &&
          gradeStepAnswer({
            answer: { answer: missed, kind: "activity" },
            language: content.template === "fillTable" ? "pt" : "en",
            step: {
              citation: null,
              content,
              id: name,
              image: null,
              imagePending: false,
              kind: "activity",
              marks: null,
              position: 0,
              skillId: null,
              ...rules,
            },
          });

        const scene =
          content.template === "scene" ? { ...content.fields, labels: sceneLabels("pt") } : null;

        const right = scene && sceneSolution(scene);

        const baseMap =
          content.template === "mapExplorer" ? await getBaseMapView(content.fields) : null;

        return [
          name,
          {
            baseMap,
            ...(scene && right && { readings: sceneResult(scene, right)?.readings, right }),
            content: scene
              ? {
                  ...content,
                  check: { explanation: " ", kind: "interaction" },
                  fields: sceneView(scene),
                }
              : showAssignment(content, "pt"),
            expected: getActivityExpected(content),
            explore: explore && {
              content: explore,
              expected: getExploreExpected(explore),
              picture: getScreenPicture({ content: { explore, text: name }, kind: "explanation" }),
            },
            picture: getScreenPicture({ content, kind: "activity" }),
            ...rules,
            missed,
            missedCheck: missedCheck && missedResult(missedCheck),
            value,
          },
        ] as const;
      },
    ),
  );

  return Object.fromEntries(
    entries.filter(([, fixture]) => fixture.content.check.kind !== "explore"),
  );
}
