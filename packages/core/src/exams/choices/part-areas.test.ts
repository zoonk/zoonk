import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import { createGoalPath } from "../../plans/create-goal-plan";
import { getGoalPath } from "../../plans/get-goal-plan";
import { getRequestProgressDateContext } from "../../progress/get-request-date-context";
import {
  ENGLISH,
  FOREIGN,
  LANGUAGES,
  MATH,
  choiceBlueprintFixture,
} from "./_test-utils/choice-blueprint";
import { choosePathExamOption } from "./choose-exam-option";

const NOW = new Date("2020-09-28T12:00:00Z");
const TIME_ZONE = "America/Sao_Paulo";

async function setup({
  areas = [LANGUAGES, ENGLISH, MATH],
  lessons = 2,
}: { areas?: string[]; lessons?: number } = {}) {
  const [user, blueprint, library] = await Promise.all([
    userFixture(),
    choiceBlueprintFixture(),
    planLibraryFixture({ skills: areas.map((area) => ({ area, lessons })) }),
  ]);

  const { goal } = await unplannedGoalFixture({
    dailyMinutes: 12,
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: blueprint.language,
    settings: { startDate: "2020-09-28" },
    userId: user.id,
  });

  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  await choosePathExamOption({
    goalId: goal.id,
    input: { group: FOREIGN, subjects: [ENGLISH], timeZone: TIME_ZONE },
  });

  return goal;
}

describe("the language an ENEM learner takes, in their plan's areas", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: TIME_ZONE,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is part of the languages area, never an area of its own", async () => {
    const goal = await setup();
    const result = await getGoalPath(goal.id);
    const areas = result.status === "ready" ? result.plan.areas : [];

    expect(areas.map(({ name, partOf }) => [name, partOf])).toStrictEqual([
      [LANGUAGES, null],
      [ENGLISH, LANGUAGES],
      [MATH, null],
    ]);
  });
});
