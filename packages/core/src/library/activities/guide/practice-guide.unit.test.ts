import {
  activityFixtureAreas,
  engineModeFixtures,
  writtenPracticeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { assert, describe, expect, it } from "vitest";
import { activityAnswerSchema } from "../activity-answer-schema";
import { type ActivityStepContent, activityContentSchema } from "../activity-templates";
import { validateWrittenActivity } from "../validate-activity";
import { buildPracticeGuide } from "./build-practice-guide";
import { gradeTurns } from "./grade-turns";
import { type GuideTurn, type PracticeGuide, practiceGuideSchema } from "./guide-contract";
import { type TurnWork, canFinish, finishTurn, isGraded, readTurn } from "./turn-progress";

const NOT_PLAYED: TurnWork = { presses: [], shown: false };
const story = { bridge: { text: "Nora runs a small shop.", title: "Nora's shop" }, hints: [] };

const stored = [
  ...activityFixtureAreas.flatMap(({ fixtures }) => Object.entries(fixtures)),
  ...Object.entries(engineModeFixtures).flatMap(([template, modes]) =>
    Object.entries(modes).map(([mode, content]) => [`${template} ${mode}`, content] as const),
  ),
].flatMap(([name, fixture]) => {
  const content = activityContentSchema.safeParse({ ...fixture, practice: story });
  return content.success ? [{ content: content.data, name }] : [];
});

const written = Object.entries(writtenPracticeFixtures).map(([name, fixture]) => {
  const activity = validateWrittenActivity(fixture);
  assert(activity.ok);
  return { content: activity.content, name };
});

const practices = [...stored, ...written];

function guideOf(content: ActivityStepContent, language = "en") {
  return buildPracticeGuide({ content, language, seed: "one" });
}

function practice(name: string) {
  const content = practices.find((item) => item.name === name)?.content;
  assert(content);
  const guide = guideOf(content);
  assert(guide);
  return { content, guide };
}

function play(guide: PracticeGuide, change: (turn: GuideTurn, index: number) => Partial<TurnWork>) {
  const graded = guide.turns.filter((turn) => isGraded(turn));

  return {
    kind: "turns" as const,
    turns: graded.map((turn, index) => {
      const work = { ...NOT_PLAYED, presses: finishTurn(turn, NOT_PLAYED), ...change(turn, index) };
      return { id: turn.id, presses: [...work.presses], shown: work.shown };
    }),
  };
}

const playRight = () => ({});

function wrongPress(turn: GuideTurn): string {
  const wrong =
    turn.move.kind === "pick" ? turn.move.options.find((option) => !option.isCorrect) : null;

  assert(wrong);
  return wrong.id;
}

/** What would leave a learner stuck, or with a verdict that says nothing. */
function problems({ turns }: PracticeGuide): string[] {
  return turns.flatMap((turn) => {
    const { id, move } = turn;
    const right = move.kind === "pick" ? move.options.filter((option) => option.isCorrect) : [];

    return [
      !canFinish(turn) && `${id} has no right answer`,
      move.kind === "pick" && right.length !== 1 && `${id} has ${right.length} right answers`,
      move.kind === "pick" &&
        new Set(move.options.map(({ text }) => text)).size !== move.options.length &&
        `${id} offers the same words twice`,
      move.kind === "tap" &&
        move.places.some((place) => !place.text || (!place.isCorrect && !place.line)) &&
        `${id} has a place without a name, or a wrong one without a reason`,
      !turn.ask && !turn.tell && turn.scene.length === 0 && `${id} is an empty screen`,
    ].filter((problem) => typeof problem === "string");
  });
}

function takesPress(press: string, count = 1): boolean {
  const presses = Array.from({ length: count }, () => press);
  const turns = [{ id: "case:fern", presses, shown: false }];
  return activityAnswerSchema.safeParse({ kind: "turns", turns }).success;
}

describe("a practice's turns", () => {
  it("lets a learner finish every tool in every language, and passes the right answers", () => {
    const found = practices.flatMap(({ content, name }) =>
      SUPPORTED_LOCALES.flatMap((language) => {
        const guide = guideOf(content, language);

        if (!guide) {
          return [];
        }

        expect(practiceGuideSchema.parse(guide)).toStrictEqual(guide);
        expect(new Set(guide.turns.map(({ id }) => id)).size).toBe(guide.turns.length);

        const grade = gradeTurns(guide, play(guide, playRight));
        const isWrong = grade?.isJudged && !grade.isCorrect;

        return [...problems(guide), ...(isWrong ? ["right answers aren't right"] : [])].map(
          (problem) => `${name} (${language}): ${problem}`,
        );
      }),
    );

    expect(found).toStrictEqual([]);
  });

  it("goes by the first press: one slip in four passes, and two don't", () => {
    const { guide } = practice("plants");

    const missFirst = (slips: number) =>
      play(guide, (turn, index) =>
        index < slips
          ? { presses: [wrongPress(turn), ...finishTurn(turn, NOT_PLAYED)] }
          : playRight(),
      );

    expect(gradeTurns(guide, missFirst(1))).toMatchObject({ isCorrect: true, score: 0.75 });

    expect(gradeTurns(guide, missFirst(2))).toMatchObject({
      isCorrect: false,
      missed: ["case:fern", "case:basil"],
    });
  });

  it("counts a turn the app did as help, and judges nothing when it did them all", () => {
    const { guide } = practice("plants");

    expect(
      gradeTurns(
        guide,
        play(guide, (_, index) => ({ shown: index === 0 })),
      ),
    ).toMatchObject({ isCorrect: true, missed: [], score: 1 });

    expect(
      gradeTurns(
        guide,
        play(guide, () => ({ shown: true })),
      ),
    ).toMatchObject({ isJudged: false, score: null });
  });

  it("moves first the handle that has room, since one can't pass the other", () => {
    const { content } = practice("distributionExplorer");
    assert(content.template === "distributionExplorer");

    const fields = {
      ...content.fields,
      handles: { from: 55, to: 70 },
      target: { from: 100, to: 130 },
    };

    const moves = guideOf({ ...content, fields })?.turns.flatMap(({ move }) =>
      move.kind === "set" ? [move.control] : [],
    );

    expect(moves).toStrictEqual(["to", "from"]);
  });

  it("leaves the whole tool to a task with more than one right way", () => {
    const { content: model } = practice("formulaModel");
    const { content: keyboard } = practice("keyboardFretboard");
    assert(model.template === "formulaModel" && model.check.kind === "numeric");
    assert(keyboard.template === "keyboardFretboard");

    const squared = {
      ...model,
      check: { ...model.check, answer: 4, inputs: [{ name: "x", value: 2 }] },
      fields: {
        outputs: [{ formula: "x ^ 2", id: "value", label: "Squared" }],
        variables: [{ initial: 0, label: "Number", max: 5, min: -5, name: "x", step: 1 }],
      },
    };

    const twoNotes = {
      ...keyboard,
      fields: {
        ...keyboard.fields,
        target: { kind: "chord" as const, quality: "major" as const, root: "D" },
      },
    };

    const kinds = [squared, twoNotes].map((content) =>
      guideOf(content)?.turns.map(({ move }) => move.kind),
    );

    expect(kinds).toStrictEqual([
      ["look", "tool"],
      ["look", "tool"],
    ]);
  });

  it("keeps a finished practice done when its lesson was rewritten while it was open", () => {
    const { guide } = practice("plants");
    const before = play(practice("note").guide, playRight);

    expect(gradeTurns(guide, before)).toMatchObject({ isCorrect: false, isJudged: false });
  });

  it("refuses more presses than any practice takes, and text no database keeps", () => {
    expect([
      takesPress("wait"),
      takesPress("x".repeat(500), 150),
      takesPress("\u0000"),
      takesPress("\uD800"),
    ]).toStrictEqual([true, false, false, false]);
  });

  it("takes a typed number as the check does, and a blank field as no answer", () => {
    const turn: GuideTurn = {
      ask: "How much?",
      id: "check",
      move: {
        accepts: { also: [0.33], value: 1 / 3, within: 0.001 },
        after: null,
        kind: "type",
        label: "How much?",
        line: null,
        miss: null,
        unit: null,
      },
      scene: [],
      tell: null,
    };

    const isDone = (press: string) => readTurn(turn, { presses: [press], shown: false }).isDone;

    expect(["0.333", "0.33"].map((press) => isDone(press))).toStrictEqual([true, true]);
    expect(["0.329", "0.3", ""].map((press) => isDone(press))).toStrictEqual([false, false, false]);
  });
});
