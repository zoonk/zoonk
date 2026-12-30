import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { uniqueLanguage } from "../_test-utils/unique-language";
import { addSkillEvidence } from "../language/levels/record-language-evidence";
import { LEVEL_WINDOW_ANSWERS } from "../sessions/_utils/level-window";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { parsePlanGraph } from "./path/plan-state";
import { refreshGoalPath } from "./refresh-goal-path";

/** A beginner lesson's questions top out at A2+, so answering them well can lift a skill to B1. */
const BEGINNER_CEILING = 1.5;

function countLessons(lessons: ReadonlyMap<string | null, number>): number {
  return [...lessons.values()].reduce((sum, count) => sum + count, 0);
}

async function setup(details: Record<string, unknown>) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["First connections", "Everyday independence", "Taking part"],
    skills: [
      { lessons: 2, level: "beginner", round: 0 },
      { lessons: 0, level: "beginner", round: 0, size: 4 },
      { lessons: 0, level: "beginner", round: 1, size: 4 },
      { lessons: 0, level: "intermediate", round: 2, size: 4 },
      { lessons: 0, level: "intermediate", round: 2, size: 4 },
    ],
  });

  const pair = { language: "en", targetLanguage: uniqueLanguage() };

  const { goal, plan } = await unplannedGoalFixture({
    ...pair,

    details: { ...details, targetScore: "C1" },
    kind: "language",
    settings: { stopsAtAim: true },
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  return { goal, library, pair, plan, user };
}

async function readPlan(planId: string) {
  const [items, saved] = await Promise.all([
    db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId, status: "todo" },
    }),
    db.query.plans.findFirst({ where: { id: planId } }).then(foundRow),
  ]);

  const lessons = Map.groupBy(items, (item) => item.skillId);

  return {
    lessons: new Map(
      [...lessons].map(([skillId, held]) => [
        skillId,
        held.reduce((sum, item) => sum + (item.lessons ?? 1), 0),
      ]),
    ),
    order: [...lessons.keys()],
    pastLevel: parsePlanGraph(saved.graph).skills.filter((skill) => skill.pastLevel),
  };
}

async function answerWell({
  skill,
  startScore,
  targetLanguage,
  userId,
  windows,
}: {
  skill: "listening" | "reading";
  startScore: number;
  targetLanguage: string;
  userId: string;
  windows: number;
}) {
  for (let window = 0; window < windows; window += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each window works from the previous live score.
    await db.transaction((tx) =>
      addSkillEvidence(tx, {
        evidence: {
          ceiling: BEGINNER_CEILING,
          correct: LEVEL_WINDOW_ANSWERS,
          total: LEVEL_WINDOW_ANSWERS,
        },
        language: targetLanguage,
        skill,
        startScore,
        userId,
      }),
    );
  }
}

describe("a language plan while lessons raise the learner's level", () => {
  it("keeps a from-zero learner's beginner situations in order and at their size", async () => {
    const { goal, library, pair, plan, user } = await setup({ level: "none" });
    const before = await readPlan(plan.id);

    expect(before.order).toStrictEqual(library.skills.map((skill) => skill.id));

    // Four easy windows of beginner reading lift the live score from A1 to B1; listening has no answers yet.
    await answerWell({
      skill: "reading",
      startScore: 0,
      targetLanguage: pair.targetLanguage,
      userId: user.id,
      windows: 4,
    });

    await refreshGoalPath({ goalId: goal.id });

    const after = await readPlan(plan.id);

    expect(after.order).toStrictEqual(before.order);
    expect(after.lessons).toStrictEqual(before.lessons);
    expect(after.pastLevel).toStrictEqual([]);
  });

  it("keeps them when a poor window lowers a reading level another goal in the language set higher", async () => {
    const { goal, pair, plan, user } = await setup({ level: "none" });
    const before = await readPlan(plan.id);

    await db
      .insert(tables.languageSkillLevels)
      .values({
        language: pair.targetLanguage,
        score: 3,
        skill: "reading",
        startScore: 3,
        userId: user.id,
      });

    await db.transaction((tx) =>
      addSkillEvidence(tx, {
        evidence: { ceiling: BEGINNER_CEILING, correct: 0, total: LEVEL_WINDOW_ANSWERS },
        language: pair.targetLanguage,
        skill: "reading",
        startScore: 3,
        userId: user.id,
      }),
    );

    await refreshGoalPath({ goalId: goal.id });
    const after = await readPlan(plan.id);

    expect(after.order).toStrictEqual(before.order);
    expect(after.lessons).toStrictEqual(before.lessons);
    expect(after.pastLevel).toStrictEqual([]);
  });

  it("brings left-out beginner situations back first once the level that left them out is gone", async () => {
    const { goal, library, plan } = await setup({ level: "none" });
    const before = await readPlan(plan.id);

    await db
      .update(tables.goals)
      .set({
        details: {
          level: "none",
          skillLevels: { listening: "B1", reading: "B1" },
          targetScore: "C1",
        },
      })
      .where(eq(tables.goals.id, goal.id));

    await refreshGoalPath({ goalId: goal.id });
    const cut = await readPlan(plan.id);

    await db
      .update(tables.goals)
      .set({ details: { level: "none", targetScore: "C1" } })
      .where(eq(tables.goals.id, goal.id));

    await refreshGoalPath({ goalId: goal.id });
    const after = await readPlan(plan.id);

    const beginner = library.skills.slice(0, 3).map((skill) => skill.id);

    expect(cut.order).not.toStrictEqual(before.order);
    expect(after.order).toStrictEqual(before.order);

    expect(beginner.map((id) => after.lessons.get(id))).toStrictEqual(
      beginner.map((id) => before.lessons.get(id)),
    );

    expect(countLessons(after.lessons)).toBe(countLessons(before.lessons));
  });

  it.each([
    {
      details: { level: "basic" },
      firstSkill: 0,
      skills: ["reading"],
      startScore: 0,
      who: "who said they know the basics",
    },
    {
      details: { level: "A2", skillLevels: { listening: "A2", reading: "A2" } },
      firstSkill: 3,
      skills: ["reading", "listening"],
      startScore: 1,
      who: "a level test placed at A2",
    },
  ] as const)(
    "keeps a learner $who at that level, not beyond",
    async ({ details, firstSkill, skills, startScore }) => {
      const { goal, library, pair, plan, user } = await setup(details);
      const before = await readPlan(plan.id);
      const planned = library.skills.slice(firstSkill).map((skill) => skill.id);

      expect(before.order).toStrictEqual(planned);

      await Promise.all(
        skills.map((skill) =>
          answerWell({
            skill,
            startScore,
            targetLanguage: pair.targetLanguage,
            userId: user.id,
            windows: 4,
          }),
        ),
      );

      await refreshGoalPath({ goalId: goal.id });

      const after = await readPlan(plan.id);

      expect(after.order).toStrictEqual(planned);
      expect(after.lessons).toStrictEqual(before.lessons);
    },
  );
});
