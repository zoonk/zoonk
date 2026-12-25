import { db, eq, foundRow, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pickItemInMock } from "../../_test-utils/shown-choice";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { mockLearnerFixture, startFullMock } from "./_test-utils/mock-learner";
import { finishMock } from "./finish-mock";
import { getMock } from "./get-mock";
import { mockConditionsSchema } from "./mock-contract";
import { saveMockAnswer } from "./save-mock-answer";

const citation = { passage: "From the notice.", sourceId: "source" };
const UTC = "UTC";
const ITEMS_PER_AREA = 8;

const AREAS = [
  { group: "P1", name: "Mathematics" },
  { group: "P2", name: "Languages" },
] as const;

const points = (value: number) => ({ unit: "points", value });

function scaledStructure() {
  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: {
        description: "Primary points convert to a 0–100 test score.",
        marking: [
          { citation, format: null, part: null, points: 1, questions: 8, wrongPoints: null },
          { citation, format: null, part: null, points: 2, questions: 8, wrongPoints: null },
        ],
        method: "scaled",
        scale: {
          fromPercent: null,
          max: 100,
          min: 0,
          name: "Test score",
          passScore: null,
          step: null,
          table: {
            citations: [citation],
            scores: [
              0, 5, 10, 15, 20, 25, 30, 35, 40, 44, 48, 52, 56, 60, 64, 68, 72, 76, 80, 84, 88, 91,
              94, 97, 100,
            ],
            year: 2027,
          },
        },
      },
      sections: [{ day: null, kind: "objective", minutes: 24, name: "Paper", questions: 16 }],
      timeLimitMinutes: 24,
      totalQuestions: 16,
    },
    rules: [],
    subjects: AREAS.map((area) => ({ citation, ...area, questions: 8, topics: [], weight: null })),
  };
}

function structure({ p2Points }: { p2Points: number }) {
  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: {
        description: "",
        marking: [
          { citation, format: null, part: "P1", points: 1, questions: 8, wrongPoints: null },
          { citation, format: null, part: "P2", points: p2Points, questions: 8, wrongPoints: null },
        ],
        method: "wrongCancelsRight",
        parts: [
          {
            citation,
            maxPoints: null,
            minimum: points(4),
            name: "P1",
            qualifying: false,
            questions: 8,
          },
          {
            citation,
            maxPoints: null,
            minimum: points(4),
            name: "P2",
            qualifying: false,
            questions: 8,
          },
        ],
        totalMinimum: { citation, unit: "points", value: 10 },
        wrongPenalty: 1,
      },
      sections: [
        { day: null, kind: "objective", minutes: 24, name: "Provas objetivas", questions: 16 },
      ],
      timeLimitMinutes: 24,
      totalQuestions: 16,
    },
    rules: [],
    subjects: AREAS.map((area) => ({ citation, ...area, questions: 8, topics: [], weight: null })),
  };
}

async function setup(examStructure: object = structure({ p2Points: 2 })) {
  const [user, blueprint, skills] = await Promise.all([
    userFixture(),
    examBlueprintFixture({
      edition: { ...EMPTY_BLUEPRINT_CONTENT.edition, year: 2027 },
      structure: examStructure,
    }),
    Promise.all(AREAS.map((area) => skillFixture({ name: `${area.name} ${crypto.randomUUID()}` }))),
  ]);

  const { goal } = await mockLearnerFixture({
    blueprintId: blueprint.id,
    skills: skills.map((skill, index) => ({ area: AREAS[index]?.name ?? "", skill })),
    userId: user.id,
  });

  await Promise.all(
    skills.flatMap((skill) =>
      Array.from({ length: ITEMS_PER_AREA }, () =>
        itemFixture({
          content: choiceItemContent(),
          examBlueprintId: blueprint.id,
          mockOnly: true,
          skillId: skill.id,
        }),
      ),
    ),
  );

  return { blueprint, goal, mathSkillId: skills[0]?.id };
}

async function readMock(id: string) {
  const result = await getMock(id);

  if (result.status !== "ready") {
    throw new Error("Expected the mock");
  }

  return result.mock;
}

type MockQuestion = { itemId: string; skillId: string };

async function answerAll({
  id,
  isRight,
}: {
  id: string;
  isRight: (question: MockQuestion) => boolean;
}) {
  const { current } = await readMock(id);

  await Promise.all(
    (current?.questions ?? []).map(async (question) =>
      saveMockAnswer({
        blockId: id,
        input: {
          answer: await pickItemInMock({
            itemId: question.itemId,
            mockId: id,
            right: isRight(question),
          }),
          durationMs: 30_000,
          flagged: false,
          itemId: question.itemId,
        },
      }),
    ),
  );
}

describe("a mock scored in the notice's points", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the points it started with when the notice is read again mid-sitting", async () => {
    const { blueprint, goal, mathSkillId } = await setup();

    const id = await startFullMock(goal.id);

    await db
      .update(tables.examBlueprints)
      .set({ structure: structure({ p2Points: 5 }) })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    await answerAll({ id, isRight: (question) => question.skillId === mathSkillId });

    await finishMock({ blockId: id, input: { timeZone: UTC } });

    const row = foundRow(await db.query.mockExams.findFirst({ where: { id } }));
    const marking = mockConditionsSchema.parse(row.conditions).marking;
    const finished = await readMock(id);

    expect(new Set(Object.values(marking?.items ?? {}).map((item) => item.points))).toStrictEqual(
      new Set([1, 2]),
    );

    expect(finished.result?.points).toMatchObject({
      asked: 24,
      earned: -8,
      max: 24,
      met: false,
      minimum: { unit: "points", value: 10 },
      parts: [
        { earned: 8, met: true, name: "P1" },
        { earned: -16, met: false, name: "P2", short: 20 },
      ],
      unjudged: [],
    });
  });

  it("converts a scaled exam's raw points, not the right answers, to its scale", async () => {
    const { goal } = await setup(scaledStructure());

    const id = await startFullMock(goal.id);
    const row = foundRow(await db.query.mockExams.findFirst({ where: { id } }));
    const items = mockConditionsSchema.parse(row.conditions).marking?.items ?? {};
    await answerAll({ id, isRight: (question) => items[question.itemId]?.points === 2 });

    await finishMock({ blockId: id, input: { timeZone: UTC } });
    const finished = await readMock(id);

    expect(finished.result).toMatchObject({
      correct: 8,
      points: { asked: 24, earned: 16, max: 24 },
      total: 16,
    });

    expect(finished.scoreNotes).toMatchObject({ counts: "rawPoints", scale: { score: 72 } });
  });
});
