import { type Goal, db, foundRow } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import {
  BIOLOGY,
  CHEMISTRY,
  ECONOMICS,
  EXPERIMENTAL,
  LAW,
  MODULES,
  PREMED,
  READING_ES,
  moduleBlueprintFixture,
} from "../exams/choices/_test-utils/choice-blueprint";
import { choosePathExamOption } from "../exams/choices/choose-exam-option";
import { findUnpickedChoices } from "../exams/choices/exam-choice-views";
import { loadExamChoiceViews, loadExamPicks } from "../exams/choices/load-exam-choices";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { parsePlanGraph } from "./path/plan-state";

const NOW = new Date("2020-09-28T12:00:00Z");
const TIME_ZONE = "America/Mexico_City";

const AREAS = [BIOLOGY, LAW, ECONOMICS, PREMED, CHEMISTRY, READING_ES];

async function setup() {
  const [user, blueprint] = await Promise.all([userFixture(), moduleBlueprintFixture()]);

  const library = await planLibraryFixture({ skills: AREAS.map((area) => ({ area, lessons: 1 })) });

  const { goal, plan } = await unplannedGoalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: "es",
    settings: { startDate: "2020-09-28" },
    timezone: TIME_ZONE,
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  return { goal, plan };
}

async function loadStudiedAreas(planId: string): Promise<string[]> {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));
  const studied = new Set(parsePlanGraph(plan.graph).skills.map((skill) => skill.area));
  return AREAS.filter((area) => studied.has(area));
}

async function asksModules(goal: Goal): Promise<boolean> {
  const views = await loadExamChoiceViews({ goal, picks: await loadExamPicks(goal.id) });
  return findUnpickedChoices(views).hasUnpickedChoice;
}

function pickModules({ goalId, subjects }: { goalId: string; subjects: string[] }) {
  return choosePathExamOption({ goalId, input: { group: MODULES, subjects, timeZone: TIME_ZONE } });
}

describe("plans of an exam whose candidates take two of its modules", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("study no module and ask which ones until the learner picks them", async () => {
    const { goal, plan } = await setup();

    await expect(loadStudiedAreas(plan.id)).resolves.toStrictEqual([READING_ES]);
    await expect(asksModules(goal)).resolves.toBe(true);
  });

  it("study exactly the modules picked, and swap them when the pick changes", async () => {
    const { goal, plan } = await setup();

    const picked = await pickModules({ goalId: goal.id, subjects: [CHEMISTRY, BIOLOGY] });

    expect(picked.status).toBe("applied");

    await expect(loadStudiedAreas(plan.id)).resolves.toStrictEqual([
      BIOLOGY,
      CHEMISTRY,
      READING_ES,
    ]);

    await expect(asksModules(goal)).resolves.toBe(false);

    await pickModules({ goalId: goal.id, subjects: [PREMED] });

    await expect(loadStudiedAreas(plan.id)).resolves.toStrictEqual([PREMED, READING_ES]);
  });

  it("refuse more modules than candidates take, or a module with one candidates can't combine it with", async () => {
    const { goal } = await setup();

    const refused = { error: "unknownOption", status: "invalid" };

    await expect(
      pickModules({ goalId: goal.id, subjects: [BIOLOGY, CHEMISTRY, LAW] }),
    ).resolves.toStrictEqual(refused);

    await expect(
      pickModules({ goalId: goal.id, subjects: [PREMED, BIOLOGY] }),
    ).resolves.toStrictEqual(refused);

    await expect(pickModules({ goalId: goal.id, subjects: [EXPERIMENTAL] })).resolves.toStrictEqual(
      refused,
    );

    await expect(
      pickModules({ goalId: goal.id, subjects: [EXPERIMENTAL, BIOLOGY] }),
    ).resolves.toStrictEqual(refused);
  });
});
