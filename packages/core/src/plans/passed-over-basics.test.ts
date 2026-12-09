import { type Skill, prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { loadPracticeClaims } from "../sessions/_utils/practice-claims";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";
import { parsePlanGraph } from "./path/plan-state";

const TODAY = new Date("2026-10-12T00:00:00Z");

function day(offset: number): Date {
  return new Date(TODAY.getTime() + offset * MS_PER_DAY);
}

function setClock(offset: number) {
  const now = new Date(day(offset).getTime() + 12 * 60 * 60 * 1000);

  vi.setSystemTime(now);

  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: day(offset),
    currentInstant: now,
    timeZone: "UTC",
  });
}

async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    phases: ["Basics", "Deeper"],
    skills: [
      { area: "English", lessons: 2, phase: 0 },
      { area: "English", lessons: 2, phase: 0 },
      { area: "English", builds: 0, lessons: 2, phase: 1 },
      { area: "English", builds: 1, lessons: 2, phase: 1 },
      { area: "Law", lessons: 4, phase: 0 },
    ],
  });

  const [grammar, vocabulary] = library.skills as [Skill, Skill];

  const { goal, plan } = await unplannedGoalFixture({
    settings: { startDate: "2026-10-12" },
    timezone: "UTC",
    userId: user.id,
  });

  const items = await Promise.all(
    library.skills.flatMap((skill) =>
      [0, 1, 2].map(() => itemFixture({ content: choiceItemContent(), skillId: skill.id })),
    ),
  );

  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const changed = await changeGoalPath({
    goalId: goal.id,
    input: { operations: [{ areas: ["English"], kind: "setAreaStart", start: "pastBasics" }] },
  });

  expect(changed.status).toBe("applied");

  const itemsOf = (skill: Skill) =>
    items.filter((item) => item.skillId === skill.id).map((item) => item.id);

  return { goal, grammar, itemsOf, plan, user, vocabulary };
}

describe("basics a learner passed over as too basic", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("rotates past skipped assignments without treating their skills as asked", async () => {
    const { goal, grammar, plan, user, vocabulary } = await setup();

    const previous = await studySessionFixture({
      goalId: goal.id,
      localDate: day(1),
      userId: user.id,
    });

    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    await Promise.all([
      studySessionBlockFixture({
        kind: "practice",
        payload: { skillIds: [grammar.id] },
        position: 0,
        sessionId: previous.id,
        status: "skipped",
      }),
      studySessionBlockFixture({
        kind: "practice",
        payload: { skillIds: [vocabulary.id] },
        position: 1,
        sessionId: previous.id,
        status: "completed",
      }),
    ]);

    setClock(7);

    const claims = await loadPracticeClaims({
      goal,
      graph: parsePlanGraph(saved.graph),
      now: new Date(),
      skillIds: [grammar.id, vocabulary.id],
      today: day(7),
      userId: user.id,
    });

    expect([...claims.lastAsked]).toStrictEqual([[vocabulary.id, day(1).getTime()]]);
  });
});
