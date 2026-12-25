import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { pickItemInMock } from "../../_test-utils/shown-choice";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { finishMock } from "./finish-mock";
import { getMock } from "./get-mock";
import { mockConditionsSchema } from "./mock-contract";
import { saveMockAnswer } from "./save-mock-answer";
import { startAnytimeMock } from "./start-anytime-mock";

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

  const goal = await goalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    timezone: UTC,
    userId: user.id,
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: skills.map((skill, index) => ({
        area: AREAS[index]?.name ?? "",
        lessons: 1,
        name: skill.name,
        round: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
  });

  await Promise.all([
    ...skills.map((skill, position) =>
      planItemFixture({ kind: "lesson", planId: plan.id, position, skillId: skill.id }),
    ),
    ...skills.flatMap((skill) =>
      Array.from({ length: ITEMS_PER_AREA }, () =>
        itemFixture({
          content: choiceItemContent(),
          examBlueprintId: blueprint.id,
          mockOnly: true,
          skillId: skill.id,
        }),
      ),
    ),
    db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" }),
  ]);

  mockSession(user.id);
  return { blueprint, goal, mathSkillId: skills[0]?.id };
}

async function readMock(id: string) {
  const result = await getMock(id);

  if (result.status !== "ready") {
    throw new Error("Expected the mock");
  }

  return result.mock;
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

    const started = await startAnytimeMock({
      goalId: goal.id,
      input: { shape: { area: null, day: null, kind: "full" } },
    });

    const id = started.status === "started" ? started.id : "";

    await db
      .update(tables.examBlueprints)
      .set({ structure: structure({ p2Points: 5 }) })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    const running = await readMock(id);

    await Promise.all(
      (running.current?.questions ?? []).map(async (question) =>
        saveMockAnswer({
          blockId: id,
          input: {
            answer: await pickItemInMock({
              itemId: question.itemId,
              mockId: id,
              right: question.skillId === mathSkillId,
            }),
            durationMs: 30_000,
            flagged: false,
            itemId: question.itemId,
          },
        }),
      ),
    );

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
});

describe("a mock of a scaled exam whose notice states each question's points", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts raw points and converts the points, not the right answers, to the exam's scale", async () => {
    const { goal } = await setup(scaledStructure());

    const started = await startAnytimeMock({
      goalId: goal.id,
      input: { shape: { area: null, day: null, kind: "full" } },
    });

    const id = started.status === "started" ? started.id : "";
    const row = foundRow(await db.query.mockExams.findFirst({ where: { id } }));
    const items = mockConditionsSchema.parse(row.conditions).marking?.items ?? {};
    const running = await readMock(id);

    await Promise.all(
      (running.current?.questions ?? []).map(async (question) =>
        saveMockAnswer({
          blockId: id,
          input: {
            answer: await pickItemInMock({
              itemId: question.itemId,
              mockId: id,
              right: items[question.itemId]?.points === 2,
            }),
            durationMs: 30_000,
            flagged: false,
            itemId: question.itemId,
          },
        }),
      ),
    );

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
