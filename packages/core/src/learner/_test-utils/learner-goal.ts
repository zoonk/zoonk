import { type Item, type Skill } from "@zoonk/db";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  choiceItemContent,
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { finishFightsFixture } from "../../plans/_test-utils/finish-fights";

export async function learnerGoalFixture({
  fightsDone = false,
  itemsPerSkill = 2,
  rounds,
  userId,
}: {
  fightsDone?: boolean;
  itemsPerSkill?: number;
  rounds: number[];
  userId: string;
}) {
  const goal = await goalFixture({ details: { placementDeclined: true }, userId });

  const chapters = await Promise.all(
    rounds.map((_, index) => libraryChapterFixture({ title: `Chapter ${index + 1}` })),
  );

  const total = rounds.reduce((sum, count) => sum + count, 0);

  const skills: Skill[] = await Promise.all(
    Array.from({ length: total }, (_, index) => skillFixture({ name: `Skill ${index + 1}` })),
  );

  const roundOf = rounds.flatMap((count, round) => Array.from({ length: count }, () => round));

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: plannedSkills(skills.map((skill, index) => ({ ...skill, round: roundOf[index] }))),
    },
  });

  await Promise.all(
    skills
      .slice(1)
      .map((skill, index) =>
        skillPrerequisiteFixture({ prerequisiteId: skills[index]?.id ?? "", skillId: skill.id }),
      ),
  );

  const planItems = await Promise.all(
    skills.map(async (skill, position) => {
      const round = roundOf[position] ?? 0;
      const chapterId = chapters[round]?.id ?? "";
      const lesson = await libraryLessonFixture({ homeChapterId: chapterId, title: skill.name });

      await Promise.all([
        chapterLessonFixture({ chapterId, lessonId: lesson.id, position }),
        lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
      ]);

      return planItemFixture({
        chapterId,
        lessonId: lesson.id,
        planId: plan.id,
        position,
        skillId: skill.id,
        stageId: round + 1,
        titleSnapshot: lesson.title,
      });
    }),
  );

  const items: Item[] = await Promise.all(
    skills.flatMap((skill) =>
      Array.from({ length: itemsPerSkill }, () =>
        itemFixture({ content: choiceItemContent(), skillId: skill.id }),
      ),
    ),
  );

  if (fightsDone) {
    await finishFightsFixture(plan.id);
  }

  return { chapters, goal, items, plan, planItems, skills };
}
