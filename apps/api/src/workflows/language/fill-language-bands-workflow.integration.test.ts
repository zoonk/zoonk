import { generateWholeSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";
import { parsePlanGraph } from "@zoonk/core/plans/path/plan-state";
import { prisma } from "@zoonk/db";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import {
  planLibraryFixture,
  unplannedGoalFixture,
} from "../../../../../packages/core/src/plans/_test-utils/plan-library";
import { createGoalPath } from "../../../../../packages/core/src/plans/create-goal-plan";
import { taskResult } from "../_test-utils/recorded-outputs";
import { fillLanguageBandsWorkflow } from "./fill-language-bands-workflow";

vi.mock("@zoonk/ai/tasks/curriculum/skill-graph-calls", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateWholeSkillGraph: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-identity-decision", () => ({
  decideLibraryIdentity: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-search-terms", () => ({ generateSearchTerms: vi.fn() }));

function situation(key: string, level: "advanced" | "beginner" | "intermediate", phase: number) {
  return {
    area: "Italiano",
    course: "italian",
    description: `Talk about ${key} in Italian`,
    estimatedLessons: 3,
    examWeight: null,
    key,
    level,
    name: `Talk about ${key} ${crypto.randomUUID().slice(0, 8)}`,
    outcome: false,
    phase,
    prerequisites: [],
    topics: [],
  };
}

const WHOLE_GRAPH: GoalSkillGraph = {
  courses: [
    {
      countrySpecific: false,
      key: "italian",
      levels: ["beginner", "intermediate", "advanced"],
      title: "Italian",
    },
  ],
  estimatedHours: 300,
  phases: [{ estimatedHours: 300, milestone: "Speak Italian", title: "Italian" }],
  skills: [
    situation("greetings", "beginner", 1),
    situation("work", "intermediate", 2),
    situation("debates", "advanced", 3),
  ],
};

describe(fillLanguageBandsWorkflow, () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
      taskResult({ subjects: subjects.map(() => ({ terms: [] })) }),
    );

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateWholeSkillGraph).mockResolvedValue({
      ...taskResult(WHOLE_GRAPH),
      repaired: [],
    });
  });

  it("adds the advanced situations a whole graph for the goal has after the plan's own", async () => {
    const [user] = await Promise.all([userFixture(), aiOrganizationFixture()]);

    const library = await planLibraryFixture({
      skills: [
        { area: "Italiano", lessons: 0, level: "beginner", size: 2 },
        { area: "Italiano", lessons: 0, level: "intermediate", round: 1, size: 2 },
      ],
    });

    const { goal, plan } = await unplannedGoalFixture({
      details: { level: "none" },
      kind: "language",
      language: "en",
      prompt: "Italian",
      targetLanguage: "it",
      userId: user.id,
    });

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const run = await start(fillLanguageBandsWorkflow, [{ goalId: goal.id }]);

    await expect(run.returnValue).resolves.toBe("filled");
    expect(generateWholeSkillGraph).toHaveBeenCalledOnce();

    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const skills = parsePlanGraph(saved.graph).skills;
    const added = skills.slice(library.graph.skills.length);

    expect(
      skills.slice(0, library.graph.skills.length).map((skill) => skill.skillId),
    ).toStrictEqual(library.graph.skills.map((skill) => skill.skillId));

    const levels = await prisma.skill.findMany({
      select: { level: true },
      where: { id: { in: added.map((skill) => skill.skillId) } },
    });

    expect(levels).toStrictEqual([{ level: "advanced" }]);
    expect(added).toMatchObject([{ round: 2 }]);
  });
});
