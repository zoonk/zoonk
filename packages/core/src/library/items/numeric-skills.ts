import "server-only";
import { type Skill, found, prisma } from "@zoonk/db";

export function takesNumericAnswers(skill: Pick<Skill, "isQuantitative">): boolean {
  return skill.isQuantitative !== false;
}

/** Internal workflow bridge: the skill must come from a pick the public boundary started. */
export async function recordNumericWrite({
  created,
  generated,
  skillId,
}: {
  created: number;
  generated: number;
  skillId: string;
}): Promise<void> {
  if (generated > 0 && created === 0) {
    return;
  }

  await found(
    prisma.orm.public.Skill.where({ id: skillId }).updateAll({ isQuantitative: created > 0 }),
  );
}
