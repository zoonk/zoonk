import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { isAnswerableStep } from "../../../lesson-player/lesson-run";
import { getLessonScreenSkillId } from "./lesson-screen-skill";
import { type LessonScreenToSave } from "./save-lesson-content";

function repairScreenSkill({
  lessonId,
  lessonSkillIds,
  screen,
}: {
  lessonId: string;
  lessonSkillIds: string[];
  screen: LessonScreenToSave;
}): LessonScreenToSave {
  if (!isAnswerableStep(screen)) {
    return screen;
  }

  const skillId = getLessonScreenSkillId({ lessonSkillIds, skillId: screen.skillId });

  if (!skillId) {
    throw new Error(`Cannot publish question screens: lesson ${lessonId} has no linked skill.`);
  }

  return { ...screen, skillId };
}

/** Holds the lesson and its questions' skills, so a merge that moves a skill's questions waits. */
export async function lockPreparedScreens(
  tx: TransactionClient,
  { lessonId, screens }: { lessonId: string; screens: LessonScreenToSave[] },
): Promise<LessonScreenToSave[]> {
  await tx.$queryRaw`SELECT id FROM library_lessons WHERE id = ${lessonId}::uuid FOR NO KEY UPDATE`;

  const skillIds = screens.flatMap((screen) =>
    screen.skillId && isUuid(screen.skillId) ? [screen.skillId] : [],
  );

  const skills = await tx.$queryRaw<{ id: string; mergedIntoId: string | null }[]>`
    SELECT id, merged_into_id AS "mergedIntoId" FROM skills
    WHERE id = ANY(${skillIds}::uuid[]) ORDER BY id FOR KEY SHARE
  `;

  const links = await tx.lessonSkill.findMany({
    orderBy: [{ createdAt: "asc" }, { skillId: "asc" }],
    where: { lessonId },
  });

  const lessonSkillIds = links.map((link) => link.skillId);
  const survivorIds = new Map(skills.map((skill) => [skill.id, skill.mergedIntoId ?? skill.id]));

  return screens.map((screen) =>
    repairScreenSkill({
      lessonId,
      lessonSkillIds,
      screen: {
        ...screen,
        skillId: screen.skillId ? (survivorIds.get(screen.skillId) ?? null) : null,
      },
    }),
  );
}
