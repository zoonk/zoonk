import { type Skill, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { MOCK_CONDITIONS } from "@zoonk/testing/fixtures/mock-conditions";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { findOwnedMock } from "../exams/mocks/_utils/owned-mock";
import { buildMockView } from "../exams/mocks/get-mock";
import { mockConditionsSchema, mockResultSchema } from "../exams/mocks/mock-contract";
import { PLAN_SHOWN } from "../learner/_test-utils/exam-test-goal";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { loadPlanMockMisses } from "./_utils/mock-misses";
import { createGoalPath } from "./create-goal-plan";
import { parsePlanSettings } from "./path/plan-state";
import { replanPathAfterMock } from "./path/replan-path-after-mock";
import { refreshGoalPath } from "./refresh-goal-path";
import { catchUpMockReplan } from "./replan-after-mock";

/** A Wednesday, so the plan's first days teach (see `shortPlanExamGoalFixture`). */
const START = new Date("2026-11-11T12:00:00Z");
const AREAS = ["Direito", "Português"] as const;
const TOPICS_PER_AREA = 4;
const UTC = "UTC";

type Outcome = "blank" | "right" | "wrong";

async function setup() {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
  vi.setSystemTime(START);

  const [user, blueprint, library] = await Promise.all([
    userFixture(),
    examBlueprintFixture({
      name: "Concurso",
      structure: blueprintStructure({
        subjects: AREAS.map((name) => ({
          citation: { passage: "passage", sourceId: "source" },
          name,
          questions: 10,
          topics: [],
          weight: null,
        })),
      }),
    }),
    planLibraryFixture({
      rounds: ["Prova"],
      skills: AREAS.flatMap((area) =>
        Array.from({ length: TOPICS_PER_AREA }, () => ({ area, lessons: 2 })),
      ),
    }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({
    ...PLAN_SHOWN,
    examBlueprintId: blueprint.id,
    kind: "exam",
    targetDate: new Date(START.getTime() + 45 * MS_PER_DAY),
    timezone: UTC,
    userId: user.id,
  });

  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const items = await Promise.all(
    library.skills.map((skill) =>
      itemFixture({
        content: choiceItemContent(),
        examBlueprintId: blueprint.id,
        skillId: skill.id,
      }),
    ),
  );

  const itemOf = (skill: Skill) => items.find((item) => item.skillId === skill.id)!;

  return { goal, itemOf, library, plan, user };
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function finishedMock({
  answers,
  finishedAt = new Date(),
  fixture,
  points = null,
}: {
  answers: { outcome: Outcome; skill: Skill }[];
  finishedAt?: Date;
  fixture: Setup;
  points?: unknown;
}) {
  const conditions = mockConditionsSchema.parse({
    ...MOCK_CONDITIONS,
    sections: [],
    timeZone: UTC,
  });

  const areaOf = (skill: Skill) =>
    fixture.library.graph.skills.find((node) => node.skillId === skill.id)?.area ?? null;

  const answerIn = (answer: { skill: Skill }, area: string) => areaOf(answer.skill) === area;

  const result = mockResultSchema.parse({
    areas: AREAS.map((name) => ({
      correct: answers.filter((answer) => answerIn(answer, name) && answer.outcome === "right")
        .length,
      name,
      part: name,
      score: null,
      secondsPerQuestion: 60,
      targetSecondsPerQuestion: null,
      total: answers.filter((answer) => answerIn(answer, name)).length,
    })),
    blank: answers.filter((answer) => answer.outcome === "blank").length,
    calibration: null,
    coherence: null,
    correct: answers.filter((answer) => answer.outcome === "right").length,
    irt: null,
    minutesUsed: 10,
    net: null,
    plannedMinutes: 10,
    points,
    preparation: null,
    previous: null,
    scoring: "raw",
    topics: answers.map((answer) => ({
      area: areaOf(answer.skill),
      correct: Number(answer.outcome === "right"),
      name: answer.skill.name,
      skillId: answer.skill.id,
      total: 1,
    })),
    total: answers.length,
    unansweredAtTimeout: 0,
  });

  const mock = foundRow(
    await db
      .insert(tables.mockExams)
      .values({
        conditions,
        finishedAt,
        goalId: fixture.goal.id,
        result,
        sectionStartedAt: finishedAt,
        startedAt: finishedAt,
        status: "finished",
        userId: fixture.user.id,
      })
      .returning(),
  );

  await Promise.all(
    answers.flatMap(({ outcome, skill }) => {
      const item = fixture.itemOf(skill);

      return [
        db
          .insert(tables.mockExamAnswers)
          .values({
            answer:
              outcome === "blank" ? undefined : { selectedIndex: outcome === "right" ? 0 : 1 },
            itemId: item.id,
            mockExamId: mock.id,
          })
          .returning()
          .then(foundRow),
        attemptFixture({
          answer: outcome === "blank" ? { dontKnow: true } : { selectedIndex: 0 },
          evidence: outcome === "blank" ? null : "independent",
          isCorrect: outcome === "right",
          itemId: item.id,
          mockExamId: mock.id,
          skillId: skill.id,
          userId: fixture.user.id,
        }),
      ];
    }),
  );

  return mock;
}

async function readPlan(planId: string) {
  const [plan, items, changes] = await Promise.all([
    db.query.plans.findFirst({ where: { id: planId } }).then(foundRow),
    db.query.planItems.findMany({ orderBy: { position: "asc" }, where: { planId } }),
    db.query.planChanges.findMany({ orderBy: { createdAt: "asc" }, where: { planId } }),
  ]);

  return {
    changes,
    inputVersion: plan.inputVersion,
    items,
    settings: parsePlanSettings(plan.settings),
    version: plan.version,
  };
}

function tested(name: string, met: boolean) {
  return {
    asked: 10,
    earned: met ? 8 : 2,
    max: 10,
    met,
    minimum: { unit: "points", value: 5 },
    name,
    projected: null,
    qualifying: false,
    short: met ? null : 3,
  };
}

function lastTopic(fixture: Setup, area: (typeof AREAS)[number]): Skill {
  const index = AREAS.indexOf(area) * TOPICS_PER_AREA + TOPICS_PER_AREA - 1;
  return fixture.library.skills[index]!;
}

/** A topic tested out by the plan and missed in a finished mock, and another missed one not taught yet. */
async function relearnSetup({ known: outcome = "wrong" }: { known?: Outcome } = {}) {
  const fixture = await setup();
  const known = fixture.library.skills[0]!;
  const missed = lastTopic(fixture, "Português");
  const taught = await db.query.lessonSkills.findMany({ where: { skillId: known.id } });

  await db
    .update(tables.planItems)
    .set({ completedAt: new Date(), status: "testedOut" })
    .where(
      matching.planItems({
        lessonId: { in: taught.map((row) => row.lessonId) },
        planId: fixture.plan.id,
      }),
    );

  const mock = await finishedMock({
    answers: [
      { outcome, skill: known },
      { outcome: "wrong", skill: missed },
    ],
    fixture,
  });

  return { fixture, known, missed, mock, taught };
}

function relearnedStatuses({
  after,
  taught,
}: {
  after: Awaited<ReturnType<typeof readPlan>>;
  taught: { lessonId: string }[];
}) {
  return after.items
    .filter((item) => taught.some((row) => row.lessonId === item.lessonId))
    .map((item) => item.status);
}

describe("path mock recovery", () => {
  it("runs queued work for a dated goal once and restores tested-out lessons to the path", async () => {
    const { fixture, mock, taught } = await relearnSetup();
    const before = await readPlan(fixture.plan.id);

    expect(relearnedStatuses({ after: before, taught })).toStrictEqual(["testedOut", "testedOut"]);

    await db
      .update(tables.plans)
      .set({ inputsKey: "old-layout" })
      .where(eq(tables.plans.id, fixture.plan.id));

    await catchUpMockReplan({ goalId: fixture.goal.id, userId: fixture.goal.userId });

    const opened = await readPlan(fixture.plan.id);

    expect(opened.settings.mockReplan).toStrictEqual({ applied: true, mockId: mock.id });
    expect(relearnedStatuses({ after: opened, taught })).toStrictEqual(["todo", "todo"]);

    expect(opened.changes.slice(before.changes.length).map(({ kind }) => kind)).toStrictEqual([
      "relearn",
    ]);

    await catchUpMockReplan({ goalId: fixture.goal.id, userId: fixture.goal.userId });

    await expect(readPlan(fixture.plan.id)).resolves.toMatchObject({ version: opened.version });
  });

  it("says in the result which missed topics now come sooner", async () => {
    const { fixture, known, missed, mock } = await relearnSetup();

    await catchUpMockReplan({ goalId: fixture.goal.id, userId: fixture.goal.userId });

    const { result } = foundRow(await db.query.mockExams.findFirst({ where: { id: mock.id } }));
    const { items } = await readPlan(fixture.plan.id);

    const next = items.flatMap(({ kind, skillId, status }) =>
      kind === "lesson" && status === "todo" ? (skillId ?? []) : [],
    );

    expect(new Set(next.slice(0, 4))).toStrictEqual(new Set([known.id, missed.id]));

    expect(new Set(mockResultSchema.parse(result).movedTopics)).toStrictEqual(
      new Set([known.name, missed.name]),
    );
  });

  it("names what moved whenever a view says the plan has followed, even one begun before it did", async () => {
    const { fixture, known, missed, mock } = await relearnSetup();
    const found = await findOwnedMock(mock.id);

    if (found.status !== "ready" || !found.owned.mock) {
      throw new Error("Expected the learner's mock");
    }

    const { owned } = found;
    await catchUpMockReplan({ goalId: fixture.goal.id, userId: fixture.goal.userId });
    const view = await buildMockView({ blockId: mock.id, mock: found.owned.mock, owned });

    expect(view.settling).toBe(false);
    expect(new Set(view.result?.movedTopics)).toStrictEqual(new Set([known.name, missed.name]));
  });

  it("leaves a topic known when the mock's question on it was left blank", async () => {
    const { fixture, taught } = await relearnSetup({ known: "blank" });

    await catchUpMockReplan({ goalId: fixture.goal.id, userId: fixture.goal.userId });

    const after = await readPlan(fixture.plan.id);

    expect(relearnedStatuses({ after, taught })).toStrictEqual(["testedOut", "testedOut"]);
  });

  it("restores what every mock since the plan last followed one missed, not only the latest", async () => {
    const { fixture, taught } = await relearnSetup();

    const latest = await finishedMock({
      answers: [{ outcome: "right", skill: lastTopic(fixture, "Direito") }],
      finishedAt: new Date(Date.now() + 60_000),
      fixture,
    });

    await catchUpMockReplan({
      goalId: fixture.goal.id,
      now: new Date(Date.now() + 120_000),
      userId: fixture.goal.userId,
    });

    const after = await readPlan(fixture.plan.id);

    expect(after.settings.mockReplan).toStrictEqual({ applied: true, mockId: latest.id });
    expect(relearnedStatuses({ after, taught })).toStrictEqual(["todo", "todo"]);
  });

  it("reopens assumed topics after a new mock miss while keeping studied lessons complete", async () => {
    const { fixture, mock, taught } = await relearnSetup();
    const lesson = taught[0]!;

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(matching.planItems({ lessonId: lesson.lessonId, planId: fixture.plan.id }));

    await refreshGoalPath({ goalId: fixture.goal.id });

    const before = await readPlan(fixture.plan.id);
    const path = { goalId: fixture.goal.id, mockId: mock.id };

    await expect(replanPathAfterMock(path)).resolves.toStrictEqual({ status: "refreshed" });
    await expect(replanPathAfterMock(path)).resolves.toStrictEqual({ status: "unchanged" });

    const after = await readPlan(fixture.plan.id);

    expect(after.version).toBe(before.version + 1);
    expect(after.settings.mockReplan).toStrictEqual({ applied: true, mockId: mock.id });
    expect(after.items.find(({ lessonId }) => lessonId === lesson.lessonId)?.status).toBe("done");
    expect(relearnedStatuses({ after, taught }).toSorted()).toStrictEqual(["done", "todo"]);
  });
});

describe(loadPlanMockMisses, () => {
  it("follows the latest mock the plan applied until a newer one finishes or four weeks pass", async () => {
    const fixture = await setup();
    const missed = lastTopic(fixture, "Direito");
    const mock = await finishedMock({ answers: [{ outcome: "wrong", skill: missed }], fixture });
    const mockReplan = { applied: true, mockId: mock.id };
    const read = (now: Date) => loadPlanMockMisses({ goalId: fixture.goal.id, mockReplan, now });

    await expect(read(new Date())).resolves.toStrictEqual(new Map([[missed.id, "missed"]]));
    await expect(read(new Date(Date.now() + 29 * MS_PER_DAY))).resolves.toStrictEqual(new Map());

    await finishedMock({
      answers: [{ outcome: "right", skill: missed }],
      finishedAt: new Date(Date.now() + 2 * MS_PER_DAY),
      fixture,
    });

    await expect(read(new Date(Date.now() + 3 * MS_PER_DAY))).resolves.toStrictEqual(new Map());
  });
});

describe("a mock's misses the plan follows", () => {
  it("reads answered misses, a part under its minimum apart, and never a blank", async () => {
    const fixture = await setup();
    const [first, second] = fixture.library.skills;
    const short = lastTopic(fixture, "Português");

    const mock = await finishedMock({
      answers: [
        { outcome: "wrong", skill: first! },
        { outcome: "blank", skill: second! },
        { outcome: "wrong", skill: short },
      ],
      fixture,
      points: {
        asked: 20,
        earned: 10,
        max: null,
        met: null,
        minimum: null,
        parts: [tested("Direito", true), tested("Português", false)],
        projected: null,
        short: null,
        unjudged: [],
      },
    });

    await expect(
      loadPlanMockMisses({
        goalId: fixture.goal.id,
        mockReplan: { applied: true, mockId: mock.id },
        now: new Date(),
      }),
    ).resolves.toStrictEqual(
      new Map([
        [first!.id, "missed"],
        [short.id, "shortPart"],
      ]),
    );
  });
});
