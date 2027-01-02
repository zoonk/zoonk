import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { mockProgressDay } from "../_test-utils/progress-day";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { examStructureSchema } from "../library/exams/blueprint-contract";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { findOwnedPlan } from "./_utils/owned-plan";
import { applyChangeOperations } from "./_utils/part-areas";
import { createGoalPath } from "./create-goal-plan";
import { type PathOperation } from "./path-plan-contract";

/** A Monday in 2020, before the learning events other tests write, so nobody's pace moves it. */
const NOW = new Date("2020-09-28T12:00:00Z");

const LANGUAGES = "Linguagens";
const ENGLISH = "Língua Inglesa";
const MATH = "Matemática";

const citation = { passage: "Conteúdo programático", sourceId: "notice" };

async function loadContext(focusAreas: string[]) {
  const user = await userFixture();
  const areas = [LANGUAGES, ENGLISH, MATH];

  const [blueprint, library] = await Promise.all([
    examBlueprintFixture({
      structure: examStructureSchema.parse(
        blueprintStructure({
          subjects: areas.map((name) => ({
            citation,
            name,
            partOf: name === ENGLISH ? LANGUAGES : null,
            questions: 10,
            topics: [`${name}: fundamentos`],
            weight: null,
          })),
        }),
      ),
    }),
    planLibraryFixture({ skills: areas.map((area) => ({ area, lessons: 2 })) }),
  ]);

  const { goal } = await unplannedGoalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { focusAreas, startDate: "2020-09-28" },
    targetDate: new Date("2020-10-19T00:00:00Z"),
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  const owned = await findOwnedPlan({ goalId: goal.id, timeZone: "UTC" });

  if (owned.status !== "ready") {
    throw new Error("Expected the learner's plan");
  }

  return owned.context;
}

async function focus({
  areas,
  from,
  narrowsTo,
}: {
  areas: string[];
  from: string[];
  /** The area only some of whose skills the learner named. */
  narrowsTo?: string;
}) {
  const context = await loadContext(from);

  const skillIds = context.state.graph.skills.flatMap((skill) =>
    skill.area === narrowsTo ? [skill.skillId] : [],
  );

  const parts = narrowsTo ? [{ area: narrowsTo, name: "Interpretação", skillIds }] : undefined;
  const operations: PathOperation[] = [{ areas, kind: "focusAreas", ...(parts && { parts }) }];
  const result = await applyChangeOperations({ context, operations });

  if ("error" in result) {
    throw new Error(`Expected the focus to apply: ${result.error}`);
  }

  return result;
}

describe("a focus on the subject the learner's foreign language is part of", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    mockProgressDay(NOW);
  });

  it("focuses the language with Linguagens, and plans the change with it", async () => {
    const result = await focus({ areas: [LANGUAGES], from: [] });

    expect(result.operations).toStrictEqual([{ areas: [LANGUAGES, ENGLISH], kind: "focusAreas" }]);

    expect(result.state.settings.focusAreas).toStrictEqual([LANGUAGES, ENGLISH]);
  });

  it("leaves the language out of a focus on one topic of Linguagens", async () => {
    const result = await focus({ areas: [LANGUAGES], from: [], narrowsTo: LANGUAGES });

    expect(result.state.settings.focusAreas).toStrictEqual([LANGUAGES]);
  });

  it("takes the language out of focus with Linguagens", async () => {
    const result = await focus({ areas: [MATH], from: [LANGUAGES, ENGLISH] });

    expect(result.operations).toStrictEqual([{ areas: [MATH], kind: "focusAreas" }]);
    expect(result.state.settings.focusAreas).toStrictEqual([MATH]);
  });
});
