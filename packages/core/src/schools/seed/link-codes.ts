import "server-only";
import { tables } from "@zoonk/db";
import { changeSharedLibrary } from "../access/shared-library";

const CURRICULUM = "bncc-2018";

/** Ties a sample's skills to what the official curriculum asks, so each shows its code as a real one does. */
export async function linkToCodes(
  skills: readonly { code: string; skillId: string }[],
): Promise<void> {
  const skillsOf = Map.groupBy(skills, ({ code }) => code);

  await changeSharedLibrary(async (client) => {
    const items = await client.query.curriculumItems.findMany({
      columns: { code: true, id: true },
      where: { code: { in: [...skillsOf.keys()] }, framework: { publisherId: CURRICULUM } },
    });

    if (items.length > 0) {
      await client
        .insert(tables.curriculumItemSkills)
        .values(
          items.flatMap(({ code, id: itemId }) =>
            (skillsOf.get(code ?? "") ?? []).map(({ skillId }) => ({
              itemId,
              linkedBy: "seed",
              share: 1,
              skillId,
            })),
          ),
        )
        .onConflictDoNothing();
    }
  });
}
