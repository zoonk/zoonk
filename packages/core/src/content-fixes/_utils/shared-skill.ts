import { type TransactionClient } from "@zoonk/db";
import { chaptersOwnedBy, lessonsOwnedBy } from "../../library/_utils/content-organization";

/** Whether lessons that aren't this company's teach the skill too, so it isn't only theirs to name. */
export async function isSkillShared(
  db: TransactionClient,
  { organizationId, skillId }: { organizationId: string; skillId: string },
): Promise<boolean> {
  // Counted by whose they are, since Zoonk's own rows have no organization to compare.
  const [lessons, ownLessons, chapters, ownChapters] = await Promise.all([
    db.lessonSkill.count({ where: { skillId } }),
    db.lessonSkill.count({
      where: { lesson: { ...lessonsOwnedBy(organizationId), ownerId: null }, skillId },
    }),
    db.chapterSkill.count({ where: { skillId } }),
    db.chapterSkill.count({
      where: { chapter: { ...chaptersOwnedBy(organizationId), ownerId: null }, skillId },
    }),
  ]);

  return lessons !== ownLessons || chapters !== ownChapters;
}
