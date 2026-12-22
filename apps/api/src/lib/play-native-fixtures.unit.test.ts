import { lessonStepAnswerSchema } from "@zoonk/core/lesson-player/contract";
import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { getActivityAnswerRules } from "@zoonk/core/library/activities/activity-answers";
import { activityContentSchema } from "@zoonk/core/library/activities/activity-templates";
import { playFieldsSchema, playedSetSchema } from "@zoonk/core/library/instruments/play-contract";
import { playSetViewSchema } from "@zoonk/core/library/instruments/play-score-contract";
import { scorePlay } from "@zoonk/core/library/instruments/score-play";
import { stepContentSchemas } from "@zoonk/core/library/steps/contract/step-contract";
import {
  activityContentFixtures,
  engineModeFixtures,
  playedAnswers,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { toAppSteps } from "./app-steps";
import { playableStepSchema } from "./openapi/schemas/library-lessons";

const FILE = new URL("../../../../packages/core/fixtures/play-sets.json", import.meta.url);

const sets = { guitar: activityContentFixtures.play, ...engineModeFixtures.play };

const base = {
  citation: null,
  id: "019b0000-0000-7000-8000-000000000001",
  image: null,
  imagePending: false,
  marks: null,
  position: 0,
  skillId: null,
};

function scoreOf(fields: unknown) {
  return scorePlay(playFieldsSchema.parse(fields)) ?? undefined;
}

function setStep(fixture: unknown): PlayableLibraryStep {
  const content = activityContentSchema.parse(fixture);

  return {
    ...base,
    content,
    kind: "activity",
    ...getActivityAnswerRules(content),
    score: scoreOf(content.fields),
  };
}

function newThing(fields: unknown): PlayableLibraryStep {
  const content = stepContentSchemas.explanation.parse({
    explore: { fields, template: "play" },
    text: "Rest your fingers here.",
  });

  return { ...base, content, kind: "explanation", score: scoreOf(fields) };
}

async function toWire(step: PlayableLibraryStep) {
  const [sent] = await toAppSteps([step]);
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- JSON drops undefined fields, as the response does.
  const wire: unknown = JSON.parse(JSON.stringify(sent));

  expect(playableStepSchema.parse(wire)).toStrictEqual(wire);

  return wire;
}

/** After an intended change to `play`, run this file with `-u` to write the native apps' fixtures again. */
describe("play sets as the native apps read them", () => {
  it("sends every family's set, a new thing, a block and every answer", async () => {
    const steps = await Promise.all(
      Object.entries(sets).map(
        async ([name, fixture]) => [name, await toWire(setStep(fixture))] as const,
      ),
    );

    const { kind: _kind, ...played } = playedAnswers.byEar;

    const fixtures = {
      answers: Object.fromEntries(
        Object.entries(playedAnswers).map(([name, answer]) => [
          name,
          lessonStepAnswerSchema.parse({ answer, kind: "activity" }),
        ]),
      ),
      block: playSetViewSchema.parse({
        played: playedSetSchema.parse(played),
        score: scoreOf(sets.guitar.fields),
      }),
      explanation: await toWire(newThing(sets.flute.fields)),
      steps: Object.fromEntries(steps),
    };

    await expect(`${JSON.stringify(fixtures, null, 2)}\n`).toMatchFileSnapshot(FILE.pathname);
  });
});
