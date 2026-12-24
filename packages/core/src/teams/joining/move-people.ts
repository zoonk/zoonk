import "server-only";
import { DbNull, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getTeamsTag } from "../access/run-teams-capability";
import { systemDb } from "../access/system-db";
import { lockCompany } from "../people/_utils/lock-company";
import { addLot } from "./_utils/add-lot";
import { agreedSchema, madeSchema } from "./_utils/list-contract";
import { undoLot } from "./_utils/undo-lot";

/** How many people one write lets in or takes out, as many as a stay's lot. */
const LOT = 100;

/**
 * Adds or undoes the next lot of a list, in a write of its own, and answers whether more is left. It goes on from
 * what's saved, so it can stop anywhere, start again and be asked by two at once: they take turns.
 */
export async function movePeople({
  listId,
  organizationId,
}: {
  listId: string;
  organizationId: string;
}): Promise<{ isDone: boolean }> {
  const isDone = await prisma.$transaction(async (tx) => {
    await lockCompany(tx, organizationId);

    const { teamsImport } = systemDb(tx, organizationId);
    const list = await teamsImport.findFirst({ where: { id: listId, kind: "people" } });
    const agreed = agreedSchema.safeParse(list?.rows);
    const made = madeSchema.safeParse(list?.made);

    if (!agreed.success || !made.success) {
      return true;
    }

    const now = new Date();
    const given = { made: made.data, now, organizationId, size: LOT };

    if (made.data.state === "adding") {
      const next = await addLot(tx, { ...given, agreed: agreed.data, listId });
      await teamsImport.updateMany({ data: { made: next }, where: { id: listId } });
      return next.state === "added";
    }

    if (made.data.state === "undoing") {
      const next = await undoLot(tx, given);
      const isUndone = next.state === "undone";

      // Nobody's facts stay behind once it's all back.
      await teamsImport.updateMany({
        data: isUndone ? { made: DbNull, rows: DbNull } : { made: next },
        where: { id: listId },
      });

      return isUndone;
    }

    return true;
  });

  revalidateCacheTags([getTeamsTag(organizationId)]);
  return { isDone };
}
