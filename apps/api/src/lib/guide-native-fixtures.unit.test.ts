import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { getActivityAnswerRules } from "@zoonk/core/library/activities/activity-answers";
import {
  type ActivityStepContent,
  activityContentSchema,
} from "@zoonk/core/library/activities/activity-templates";
import { buildPracticeGuide } from "@zoonk/core/library/activities/guide/build-practice-guide";
import { type GuideTurn } from "@zoonk/core/library/activities/guide/guide-contract";
import { finishTurn, isGraded, readTurn } from "@zoonk/core/library/activities/guide/turn-progress";
import { verifyActivityPrograms } from "@zoonk/core/library/activities/programs/verify-activity-programs";
import { validateWrittenActivity } from "@zoonk/core/library/activities/validate-activity";
import {
  activityContentFixtures,
  writtenPracticeFixtures,
  writtenPracticeLanguages,
} from "@zoonk/testing/fixtures/activity-contents";
import { assert, describe, expect, it } from "vitest";
import { toAppSteps } from "./app-steps";
import { playableStepSchema } from "./openapi/schemas/library-lessons";

const FILE = new URL("../../../../packages/core/fixtures/practice-guides.json", import.meta.url);

const base = {
  citation: null,
  id: "019b0000-0000-7000-8000-000000000001",
  image: null,
  imagePending: false,
  marks: null,
  position: 0,
  skillId: null,
};

const story = {
  bridge: {
    text: "Nora shows you the first one, already done. The next ones are yours.",
    title: "Nora's turn",
  },
  hints: [],
};

type Practice = { content: ActivityStepContent; language: string; name: string };

const drawn = Object.entries(activityContentFixtures).map(([name, fixture]): Practice => ({
  content: activityContentSchema.parse({ ...fixture, practice: story }),
  language: "en",
  name,
}));

/** Written ones are stored as publishing stores them, with what their programs showed. */
async function publish(): Promise<Practice[]> {
  const contents = Object.values(writtenPracticeFixtures).map((fixture) => {
    const practice = validateWrittenActivity(fixture);
    assert(practice.ok);
    return practice.content;
  });

  const verified = await verifyActivityPrograms(contents);

  expect(verified.flatMap(({ issues }) => issues)).toStrictEqual([]);

  return Object.entries(writtenPracticeLanguages).flatMap(([name, language], index) => {
    const content = verified[index]?.content;
    return content ? [{ content, language, name }] : [];
  });
}

async function toWire(step: PlayableLibraryStep, language: string) {
  const [sent] = await toAppSteps({ language, steps: [step] });
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- JSON drops undefined fields, as the response does.
  const wire: unknown = JSON.parse(JSON.stringify(sent));

  expect(playableStepSchema.parse(wire)).toStrictEqual(wire);

  return wire;
}

function wrongPress({ move }: GuideTurn): string[] {
  if (move.kind === "pick" || move.kind === "tap") {
    const options = move.kind === "pick" ? move.options : move.places;

    return options
      .filter((option) => !option.isCorrect)
      .slice(0, 1)
      .map(({ id }) => id);
  }

  if (move.kind === "build") {
    const right = new Set(move.order.map(({ id }) => id));

    return move.pieces
      .filter(({ id }) => !right.has(id))
      .slice(0, 1)
      .map(({ id }) => id);
  }

  return move.kind === "type" ? [String(move.accepts.value + move.accepts.within * 2 + 1)] : [];
}

/** A miss and then the right presses, with where each one leaves the turn. */
function play(turn: GuideTurn) {
  const wrong = wrongPress(turn);
  const presses = [...wrong, ...finishTurn(turn, { presses: wrong, shown: false })];

  return {
    presses: presses.map((press, index) => {
      const { scene: _scene, ...progress } = readTurn(turn, {
        presses: presses.slice(0, index + 1),
        shown: false,
      });

      return { press, ...progress };
    }),
    turn: turn.id,
  };
}

/** After an intended change to a guide, run this file with `-u` to write the native apps' fixtures again. */
describe("guided practices as the native apps read them", () => {
  it("sends every tool's turns, and says where each press leaves one", async () => {
    const practices = [...drawn, ...(await publish())].flatMap(({ content, language, name }) => {
      const guide = buildPracticeGuide({ content, language, seed: name });
      return guide ? [{ content, guide, language, name }] : [];
    });

    const lines = await Promise.all(
      practices.map(async ({ content, guide, language, name }) => {
        const rules = getActivityAnswerRules(content);

        const step = await toWire(
          { ...base, content, guide, kind: "activity", ...rules },
          language,
        );

        const plays = guide.turns.filter((turn) => isGraded(turn)).map((turn) => play(turn));
        return `${JSON.stringify(name)}: ${JSON.stringify({ language, plays, step })}`;
      }),
    );

    // One practice a line, so a change to a guide shows as that practice's line.
    await expect(`{\n${lines.join(",\n")}\n}\n`).toMatchFileSnapshot(FILE.pathname);
  });
});
