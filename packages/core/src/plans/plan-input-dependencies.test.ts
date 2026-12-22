import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  chapterSkillFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { resolvePlanInputDependents } from "./_utils/plan-input-dependencies";

async function learnerPlan(sourceSkillIds: string[] = []) {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  return planFixture({ goalId: goal.id, sourceSkillIds });
}

describe(resolvePlanInputDependents, () => {
  it("finds the plans that read a lesson through its items, its skills, a merged skill or its chapter's tag", async () => {
    const [chapter, lesson, taught, tag, unrelated] = await Promise.all([
      libraryChapterFixture(),
      libraryLessonFixture(),
      skillFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    const alias = await skillFixture({ mergedIntoId: taught.id });

    await Promise.all([
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: taught.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: tag.id }),
    ]);

    const [onItem, onSkill, onAlias, onTag] = await Promise.all([
      learnerPlan(),
      learnerPlan([taught.id]),
      learnerPlan([alias.id]),
      learnerPlan([tag.id]),
      learnerPlan([unrelated.id]),
    ]);

    await planItemFixture({ lessonId: lesson.id, planId: onItem.id });

    await expect(
      resolvePlanInputDependents(prisma, { lessonIds: [lesson.id] }),
    ).resolves.toStrictEqual([onItem.id, onSkill.id, onTag.id].toSorted());

    await expect(
      resolvePlanInputDependents(prisma, { skillIds: [taught.id] }),
    ).resolves.toStrictEqual([onSkill.id, onAlias.id].toSorted());
  });
});
