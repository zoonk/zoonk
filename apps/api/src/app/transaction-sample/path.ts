import { refreshGoalPath } from "@zoonk/core/plans/refresh-goal-path";
import { db, matching, tables } from "@zoonk/db";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";

const PATH_ZONE = "UTC";
const GOAL_CREATED_AT = new Date("2026-08-01T12:00:00Z");
type ChapterSpec = { area?: string; lessons: number; round?: number; title: string };

async function chapterFixture({
  area,
  lessons,
  ownQuestionsOnly,
  round = 0,
  title,
}: ChapterSpec & { ownQuestionsOnly: boolean }) {
  const chapter = await libraryChapterFixture({ title });

  const rows = await Promise.all(
    Array.from({ length: lessons }, async (_, position) => {
      const [{ lesson, steps }, skill] = await Promise.all([
        playableLessonFixture({
          lesson: {
            description: `What lesson ${position + 1} of ${title} teaches.`,
            estimatedMinutes: 4,
            homeChapterId: chapter.id,
            title: `${title} ${position + 1}`,
          },
          steps: ["explanation", "check"],
        }),
        skillFixture({ name: `${title} skill ${position + 1}` }),
      ]);

      await Promise.all([
        chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
        lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ownQuestionsOnly
          ? askedItemFixture({ skillId: skill.id, steps })
          : Promise.all(
              Array.from({ length: 3 }, () =>
                itemFixture({ content: choiceItemContent(), skillId: skill.id }),
              ),
            ),
      ]);

      return { lesson, skill, steps };
    }),
  );

  return { area, chapter, round, rows };
}

/** The lesson's check as a bank question, as saving a lesson's content stores it. */
async function askedItemFixture({
  skillId,
  steps,
}: {
  skillId: string;
  steps: readonly { id: string; kind: string }[];
}) {
  const item = await itemFixture({ content: choiceItemContent(), skillId });

  await db
    .update(tables.steps)
    .set({ itemId: item.id, skillId })
    .where(
      matching.steps({
        id: { in: steps.flatMap((step) => (step.kind === "check" ? [step.id] : [])) },
      }),
    );
}

/**
 * A learner's goal whose plan is a path of chapters with written lessons, each lesson teaching a
 * skill of its own that has questions. The path is the one the plan's own builder saves.
 */
export async function buildPath(userId: string) {
  const chapters = [{ lessons: 4, title: "How shares work" }];
  const ownQuestionsOnly = false;
  const user = { id: userId };
  const goal = await goalFixture({
    createdAt: GOAL_CREATED_AT,
    details: { placementDeclined: true },
    timezone: PATH_ZONE,
    userId: user.id,
  });

  const built = await Promise.all(
    chapters.map((chapter) => chapterFixture({ ...chapter, ownQuestionsOnly })),
  );

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: built.flatMap(({ area, round, rows }) =>
        plannedSkills(rows.map(({ skill }) => ({ ...skill, area: area ?? null, round }))),
      ),
    },
    inputsKey: null,
  });

  const rows = built.flatMap(({ chapter, rows: lessons }) =>
    lessons.map(({ lesson, skill }) => ({ chapterId: chapter.id, lesson, skill })),
  );

  await Promise.all(
    rows.map(({ chapterId, lesson, skill }, position) =>
      planItemFixture({
        chapterId,
        lessonId: lesson.id,
        planId: plan.id,
        position,
        skillId: skill.id,
        stage: null,
        titleSnapshot: lesson.title,
      }),
    ),
  );

  {
    await refreshGoalPath({ goalId: goal.id });
  }

  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

  const first = built[0]!.rows[0]!;
  return {
    goalId: goal.id,
    lessonId: first.lesson.id,
    stepId: first.steps.find((s) => s.kind === "check")!.id,
  };
}
