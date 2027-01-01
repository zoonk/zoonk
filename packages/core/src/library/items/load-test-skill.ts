import "server-only";
import { db, foundRow } from "@zoonk/db";
import { ITEM_WRITING_SKILL_SELECT } from "./item-writing-skill";
import { getItemSituation } from "./used-situations";

export async function loadTestSkill(skillId: string) {
  const [skill, existing] = await Promise.all([
    db.query.skills
      .findFirst({
        ...ITEM_WRITING_SKILL_SELECT,
        where: {
          id: skillId,
          organizationId: { isNull: true },
          ownerId: { isNull: true },
          visibility: "public",
        },
      })
      .then(foundRow),

    db.query.items.findMany({
      columns: { content: true },
      where: {
        OR: [{ field: { isNull: true } }, { heldFor: "test" }],
        examBlueprintId: { isNull: true },
        organizationId: { isNull: true },
        skillId,
        teamOnly: false,
      },
      with: { set: { columns: { content: true } } },
    }),
  ]);

  const usedSituations = existing.flatMap((item) => getItemSituation(item) ?? []);

  return { skill, usedSituations };
}
