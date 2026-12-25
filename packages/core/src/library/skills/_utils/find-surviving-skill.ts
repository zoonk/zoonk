import "server-only";
import { type Skill, db } from "@zoonk/db";

/** A merge repoints every skill merged into its duplicate, so a survivor is never merged itself. */
export async function findSurvivingSkill(skillId: string): Promise<Skill | null> {
  const skill = await db.query.skills.findFirst({
    where: { id: skillId },
    with: { mergedInto: true },
  });

  return skill?.mergedInto ?? skill ?? null;
}
