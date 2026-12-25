import { type TransactionClient, eq, matching, tables } from "@zoonk/db";

/** Whether lessons that aren't this company's teach the skill too, so it isn't only theirs to name. */
export async function isSkillShared(
  db: TransactionClient,
  { organizationId, skillId }: { organizationId: string; skillId: string },
): Promise<boolean> {
  // Counted by whose they are, since Zoonk's own rows have no organization to compare.
  const [lessons, ownLessons, chapters, ownChapters] = await Promise.all([
    db.$count(tables.lessonSkills, eq(tables.lessonSkills.skillId, skillId)),
    db.$count(
      tables.lessonSkills,
      matching.lessonSkills({ lesson: { organizationId, ownerId: { isNull: true } }, skillId }),
    ),
    db.$count(tables.chapterSkills, eq(tables.chapterSkills.skillId, skillId)),
    db.$count(
      tables.chapterSkills,
      matching.chapterSkills({ chapter: { organizationId, ownerId: { isNull: true } }, skillId }),
    ),
  ]);

  return lessons !== ownLessons || chapters !== ownChapters;
}
