import { randomUUID } from "node:crypto";
import { type Course, db, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { type skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { createGoalPath } from "../../../plans/create-goal-plan";
import { uniqueWord } from "../../identity/_test-utils/identity-mocks";
import { saveOutlineChapter } from "../save-outline-chapter";

export const WAITING_START = new Date("2020-09-28T12:00:00Z");

type Skill = Awaited<ReturnType<typeof skillFixture>>;

export async function waitingGoal(...skills: Skill[]) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { answered: ["purpose", "level", "targetDate", "buddy", "placement", "schedule"] },
    userId: user.id,
  });

  const plan = foundRow(
    await db
      .insert(tables.plans)
      .values({ goalId: goal.id, settings: { startDate: toIsoDay(WAITING_START) } })
      .returning(),
  );

  await createGoalPath({
    goalId: goal.id,
    graph: {
      skills: skills.map((skill) => ({
        area: "Physics",
        lessons: 2,
        name: skill.name,
        round: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
  });

  return { goal, plan };
}

export async function outlineSkill(
  skill: Skill,
  { course: givenCourse }: { course?: Pick<Course, "id"> } = {},
): Promise<string[]> {
  const course = givenCourse ?? (await courseFixture({ outlineStatus: "running" }));
  const word = uniqueWord();

  const saved = await saveOutlineChapter({
    chapter: {
      description: `What chapter ${word} covers`,
      lessons: ["one", "two"].map((part) => ({
        canDo: `Do part ${part} ${word}`,
        description: `Why part ${part} ${word} matters`,
        estimatedMinutes: 3,
        skills: [`Skill ${part} ${word}`],
        title: `Part ${part} ${word}`,
      })),
      objectives: ["Explain the idea"],
      skillKeys: ["first"],
      title: `Chapter ${word}`,
      tools: [],
    },
    courseId: course.id,
    goalSkills: [{ description: skill.description, id: skill.id, key: "first", name: skill.name }],
    level: "beginner",
    position: 0,
    provenance: {
      generatedAt: WAITING_START,
      model: "openai/gpt-6-sol",
      promptVersion: "v1",
      runId: "run",
    },
    scope: {
      generalGoal: "Learn physics",
      language: "en",
      ownerId: null,
      targetLanguage: null,
      teamId: null,
    },
    workflowRunId: randomUUID(),
  });

  return saved.lessonIds;
}

export async function plannedLessons(planId: string): Promise<string[]> {
  const items = await db.query.planItems.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId },
  });

  return items.map((item) => item.lessonId ?? item.skillId ?? "");
}
