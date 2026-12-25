import "server-only";
import { type Skill, prisma } from "@zoonk/db";

/** A merge repoints every skill merged into its duplicate, so a survivor is never merged itself. */
export async function findSurvivingSkill(skillId: string): Promise<Skill | null> {
  const skill = await prisma.skill.findUnique({
    include: { mergedInto: true },
    where: { id: skillId },
  });

  return skill && (skill.mergedInto ?? skill);
}
