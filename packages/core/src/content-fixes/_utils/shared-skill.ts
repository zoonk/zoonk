import { type TransactionClient, and, countRows } from "@zoonk/db";

/** Whether lessons that aren't this company's teach the skill too, so it isn't only theirs to name. */
export async function isSkillShared(
  db: TransactionClient,
  { organizationId, skillId }: { organizationId: string; skillId: string },
): Promise<boolean> {
  // Counted by whose they are, since Zoonk's own rows have no organization to compare.
  const [lessons, ownLessons, chapters, ownChapters] = await Promise.all([
    countRows(db.orm.public.LessonSkill.where({ skillId })),
    countRows(
      db.orm.public.LessonSkill.where((row) =>
        and(
          row.lesson.some((lesson) =>
            and(lesson.organizationId.eq(organizationId), lesson.ownerId.isNull()),
          ),
          row.skillId.eq(skillId),
        ),
      ),
    ),
    countRows(db.orm.public.ChapterSkill.where({ skillId })),
    countRows(
      db.orm.public.ChapterSkill.where((row) =>
        and(
          row.chapter.some((chapter) =>
            and(chapter.organizationId.eq(organizationId), chapter.ownerId.isNull()),
          ),
          row.skillId.eq(skillId),
        ),
      ),
    ),
  ]);

  return lessons !== ownLessons || chapters !== ownChapters;
}
