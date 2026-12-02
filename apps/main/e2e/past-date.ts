import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { lessonSkillFixture, libraryLessonsFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { MS_PER_DAY } from "@zoonk/utils/date";

const LEARN_KINDS = ["chapter", "lesson"] as const;
const DATE_DAYS_AGO = -3;
const HELD_BACK_DAYS_AGO = -4;
const START_DAYS_AGO = -7;

export function isoDaysFromNow(days: number): string {
  return new Date(Date.now() + days * MS_PER_DAY).toISOString().slice(0, 10);
}

export async function readTargetDate(goalId: string): Promise<string | null> {
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });
  return goal.targetDate?.toISOString().slice(0, 10) ?? null;
}

export function countSetAside(goalId: string): Promise<number> {
  return prisma.planItem.count({
    where: { kind: { in: [...LEARN_KINDS] }, plan: { goalId }, status: "skipped" },
  });
}

export async function createPastDateGoal(kind: "exam" | "learn") {
  const date = isoDaysFromNow(DATE_DAYS_AGO);
  const scheduledFor = new Date(isoDaysFromNow(HELD_BACK_DAYS_AGO));
  const startDate = isoDaysFromNow(START_DAYS_AGO);

  const [user, skill, lessons] = await Promise.all([
    createE2EUser(getBaseURL()),
    skillFixture({ name: "Fractions" }),
    libraryLessonsFixture(2, { contentStatus: "completed", estimatedMinutes: 3 }),
  ]);

  const goal = await goalFixture({
    kind,
    targetDate: new Date(date),
    timezone: "UTC",
    userId: user.id,
  });

  await Promise.all([
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills([{ ...skill, lessons: lessons.length }]) },
      items: lessons.map((lesson) => ({
        lessonId: lesson.id,
        scheduledFor,
        skillId: skill.id,
        status: "skipped",
        titleSnapshot: lesson.title,
      })),
      phases: [{ name: "Basics", startDate }],
      settings: { startDate },
    }),
    ...lessons.map((lesson) => lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id })),
  ]);

  return { date, goalId: goal.id, setAside: await countSetAside(goal.id), user };
}
